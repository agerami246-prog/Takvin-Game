import type { GameSave } from '../types/game';

export type TutorialInputMode = 'desktop' | 'touch';

export type TutorialPointerType = 'mouse' | 'touch' | 'pen';

export interface TutorialMediaMatch {
  readonly matches: boolean;
}

export interface TutorialInputEnv {
  readonly pointerFineMatches?: boolean | null;
  readonly anyPointerFineMatches?: boolean | null;
  readonly pointerCoarseMatches?: boolean | null;
  readonly hoverMatches?: boolean | null;
  readonly anyHoverMatches?: boolean | null;
  readonly maxTouchPoints?: number | null;
  readonly hasTouchStart?: boolean | null;
  readonly isTauri?: boolean | null;
  readonly isCapacitorNative?: boolean | null;
  readonly userAgent?: string | null;
  readonly platform?: string | null;
  readonly viewportWidth?: number | null;
  readonly lastObservedPointerType?: TutorialPointerType | null;
  readonly matchMedia?: ((query: string) => TutorialMediaMatch | null | undefined) | null;
}

export type SpotlightTargetId = 'btn-terraform' | 'btn-build' | 'btn-cards';

export type SpotlightStepKey = 'camera' | 'terraforming' | 'build' | 'cards';

export interface SpotlightStepCopy {
  readonly key: SpotlightStepKey;
  readonly stepIndex: number;
  readonly targetId: SpotlightTargetId | null;
  readonly inputMode: TutorialInputMode;
  readonly visualMode: 'mouse' | 'touch' | 'spotlight';
  readonly titleFa: string;
  readonly descriptionFa: string;
  readonly controlHintsFa: readonly string[];
  readonly escHintFa: string | null;
  readonly primaryCtaLabelFa: string;
  readonly canAutoAdvanceOnCanvasGesture: boolean;
}

export interface SpotlightRect {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
  readonly right: number;
  readonly bottom: number;
}

export interface SpotlightSafeAreaInsets {
  readonly top?: number;
  readonly bottom?: number;
  readonly left?: number;
  readonly right?: number;
}

export interface SpotlightLayoutInput {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly targetRect: SpotlightRect | null;
  readonly cardHeightEstimate?: number;
  readonly padding?: number;
  readonly safeArea?: SpotlightSafeAreaInsets;
  readonly preferredPlacement?: 'auto' | 'top' | 'bottom' | 'left' | 'right';
}

export type SpotlightCardPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center' | 'camera_stage';
export type SpotlightArrowDirection = 'up' | 'down' | 'left' | 'right' | 'none';

export interface SpotlightLayoutResult {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly hole: SpotlightRect | null;
  readonly card: {
    readonly width: number;
    readonly left: number;
    readonly top: number;
    readonly placement: SpotlightCardPlacement;
  };
  readonly arrow: {
    readonly direction: SpotlightArrowDirection;
    readonly offsetPx: number;
  };
}

export interface TutorialSessionState {
  readonly stepIndex: number;
  readonly isDismissed: boolean;
  readonly isReplay: boolean;
  readonly baselineBuiltPlotsCount: number;
  readonly baselineCardIndex: number;
}

export const SPOTLIGHT_TUTORIAL_STEP_COUNT = 4 as const;

const MOBILE_UA_PATTERN = /android|iphone|ipad|ipod|mobile|blackberry|iemobile|opera mini/i;
const DESKTOP_UA_PATTERN = /windows nt|macintosh|mac os x|linux x86_64|x11|cros/i;

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeNonNegativeFinite(value: number | null | undefined, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function queryMedia(
  matchMediaFn: ((query: string) => TutorialMediaMatch | null | undefined) | null | undefined,
  query: string,
): boolean | null {
  if (typeof matchMediaFn !== 'function') {
    return null;
  }
  try {
    const result = matchMediaFn(query);
    if (result && typeof result.matches === 'boolean') {
      return result.matches;
    }
  } catch {
    return null;
  }
  return null;
}

function detectGlobalTauri(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as Record<string, unknown>;
  return Boolean(win.__TAURI__ || win.__TAURI_INTERNALS__ || win.__TAURI_IPC__);
}

function detectGlobalCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  try {
    return Boolean(win.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

/**
 * Pure, deterministic input-mode resolver for the Spotlight Coach Marks tutorial.
 *
 * Returns `'desktop'` for Windows/Desktop/Tauri mouse+keyboard environments and
 * for touch-capable laptops when a mouse/fine pointer is active or observed dynamically.
 * Returns `'touch'` for mobile / touch-only devices.
 */
export function resolveTutorialInputMode(env?: TutorialInputEnv): TutorialInputMode {
  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';

  // Dynamic override: if the user actively moved/clicked a real mouse (e.g., on a touch laptop),
  // switch immediately to desktop guidance.
  if (env?.lastObservedPointerType === 'mouse') {
    return 'desktop';
  }

  const isCapacitorNative =
    env?.isCapacitorNative !== undefined && env.isCapacitorNative !== null
      ? Boolean(env.isCapacitorNative)
      : detectGlobalCapacitorNative();

  if (isCapacitorNative) {
    return 'touch';
  }

  const matchMediaFn =
    env?.matchMedia !== undefined
      ? env.matchMedia
      : hasWindow && typeof window.matchMedia === 'function'
        ? (q: string) => window.matchMedia(q)
        : null;

  const pointerFine =
    env?.pointerFineMatches !== undefined && env.pointerFineMatches !== null
      ? Boolean(env.pointerFineMatches)
      : queryMedia(matchMediaFn, '(pointer: fine)');

  const anyPointerFine =
    env?.anyPointerFineMatches !== undefined && env.anyPointerFineMatches !== null
      ? Boolean(env.anyPointerFineMatches)
      : queryMedia(matchMediaFn, '(any-pointer: fine)');

  const pointerCoarse =
    env?.pointerCoarseMatches !== undefined && env.pointerCoarseMatches !== null
      ? Boolean(env.pointerCoarseMatches)
      : queryMedia(matchMediaFn, '(pointer: coarse)');

  const hoverFine =
    env?.hoverMatches !== undefined && env.hoverMatches !== null
      ? Boolean(env.hoverMatches)
      : queryMedia(matchMediaFn, '(hover: hover)');

  const anyHoverFine =
    env?.anyHoverMatches !== undefined && env.anyHoverMatches !== null
      ? Boolean(env.anyHoverMatches)
      : queryMedia(matchMediaFn, '(any-hover: hover)');

  const maxTouchPoints = sanitizeNonNegativeFinite(
    env?.maxTouchPoints !== undefined
      ? env.maxTouchPoints
      : hasNavigator
        ? navigator.maxTouchPoints
        : 0,
    0,
  );

  const hasTouchStart =
    env?.hasTouchStart !== undefined && env.hasTouchStart !== null
      ? Boolean(env.hasTouchStart)
      : hasWindow && 'ontouchstart' in window;

  const isTauri =
    env?.isTauri !== undefined && env.isTauri !== null
      ? Boolean(env.isTauri)
      : detectGlobalTauri();

  const userAgent =
    typeof env?.userAgent === 'string'
      ? env.userAgent
      : hasNavigator && typeof navigator.userAgent === 'string'
        ? navigator.userAgent
        : '';

  const isMobileUa = MOBILE_UA_PATTERN.test(userAgent);
  const isDesktopUa = DESKTOP_UA_PATTERN.test(userAgent) && !isMobileUa;

  // Tauri desktop build (Windows/macOS/Linux): desktop unless explicitly tablet/touch-only
  if (isTauri) {
    const tauriTouchOnly =
      pointerCoarse === true && pointerFine === false && anyPointerFine === false;
    return tauriTouchOnly ? 'touch' : 'desktop';
  }

  // Primary fine pointer (mouse / trackpad), even if laptop also has touch screen
  if (pointerFine === true) {
    return 'desktop';
  }

  // If primary pointer is explicitly coarse and fine pointer is NOT primary
  if (pointerCoarse === true && pointerFine === false) {
    // Touchscreen laptop may still have hover/fine secondary pointer if desktop UA and not explicitly observed touch
    if (
      anyPointerFine === true &&
      (hoverFine === true || anyHoverFine === true) &&
      isDesktopUa &&
      env?.lastObservedPointerType !== 'touch'
    ) {
      return 'desktop';
    }
    return 'touch';
  }

  // Secondary fine pointer + hover + non-mobile environment
  if (anyPointerFine === true && (hoverFine === true || anyHoverFine === true) && !isMobileUa) {
    return 'desktop';
  }

  // Touch-only heuristic when matchMedia gives partial/null results
  const touchOnlySignals =
    isMobileUa ||
    ((maxTouchPoints > 0 || hasTouchStart) &&
      anyPointerFine !== true &&
      hoverFine !== true);

  if (touchOnlySignals) {
    return 'touch';
  }

  if (isDesktopUa || maxTouchPoints === 0) {
    return 'desktop';
  }

  return 'touch';
}

export interface StepCopyContext {
  readonly isLiveTerraformingActive?: boolean;
  readonly isBuildPlacementMode?: boolean;
  readonly isCardsModalOpen?: boolean;
}

export function getSpotlightStepCopy(
  rawStepIndex: number,
  inputMode: TutorialInputMode,
  context?: StepCopyContext,
): SpotlightStepCopy {
  const safeIndex = Math.max(
    0,
    Math.min(
      SPOTLIGHT_TUTORIAL_STEP_COUNT - 1,
      Number.isFinite(rawStepIndex) ? Math.floor(rawStepIndex) : 0,
    ),
  );

  if (safeIndex === 0) {
    if (inputMode === 'desktop') {
      return {
        key: 'camera',
        stepIndex: 0,
        targetId: null,
        inputMode,
        visualMode: 'mouse',
        titleFa: 'کنترل دوربین سیاره',
        descriptionFa: 'سیاره را بچرخان یا «فهمیدم» را بزن.',
        controlHintsFa: [
          'کلیک چپ و کشیدن ماوس: چرخاندن سیاره',
          'غلتک (اسکرول) ماوس: نزدیک و دور کردن (زوم)',
        ],
        escHintFa: 'کلید Esc: بستن پنجره‌ها',
        primaryCtaLabelFa: 'فهمیدم',
        canAutoAdvanceOnCanvasGesture: true,
      };
    }

    return {
      key: 'camera',
      stepIndex: 0,
      targetId: null,
      inputMode,
      visualMode: 'touch',
      titleFa: 'کنترل دوربین سیاره',
      descriptionFa: 'روی سیاره بکش تا بچرخد، یا «فهمیدم» را بزن.',
      controlHintsFa: [
        'کشیدن با یک انگشت: چرخاندن و جابه‌جایی سیاره',
        'دو انگشت (نیشگون): نزدیک و دور کردن (زوم)',
      ],
      escHintFa: null,
      primaryCtaLabelFa: 'فهمیدم',
      canAutoAdvanceOnCanvasGesture: true,
    };
  }

  if (safeIndex === 1) {
    if (inputMode === 'desktop') {
      return {
        key: 'terraforming',
        stepIndex: 1,
        targetId: 'btn-terraform',
        inputMode,
        visualMode: 'spotlight',
        titleFa: 'شکل‌دهی سیاره',
        descriptionFa: context?.isLiveTerraformingActive
          ? 'روی سیاره بکش تا کوه و دریا بسازی؛ سپس مرحله بعد را بزن.'
          : 'اینجا کلیک کن و با نگه داشتن کلیک چپ روی سیاره بکش',
        controlHintsFa: context?.isLiveTerraformingActive
          ? ['نگه داشتن کلیک چپ و کشیدن روی سیاره: شکل‌دهی سطح']
          : [],
        escHintFa: context?.isLiveTerraformingActive ? 'کلید Esc: بازگشت از شکل‌دهی' : null,
        primaryCtaLabelFa: 'مرحله بعد',
        canAutoAdvanceOnCanvasGesture: false,
      };
    }

    return {
      key: 'terraforming',
      stepIndex: 1,
      targetId: 'btn-terraform',
      inputMode,
      visualMode: 'spotlight',
      titleFa: 'شکل‌دهی سیاره',
      descriptionFa: context?.isLiveTerraformingActive
        ? 'با انگشت روی سیاره بکش تا کوه و دریا بسازی.'
        : 'اینجا را لمس کن و با انگشت روی سیاره بکش',
      controlHintsFa: context?.isLiveTerraformingActive
        ? ['کشیدن با انگشت روی سیاره: شکل‌دهی سطح']
        : [],
      escHintFa: null,
      primaryCtaLabelFa: 'مرحله بعد',
      canAutoAdvanceOnCanvasGesture: false,
    };
  }

  if (safeIndex === 2) {
    if (inputMode === 'desktop') {
      return {
        key: 'build',
        stepIndex: 2,
        targetId: 'btn-build',
        inputMode,
        visualMode: 'spotlight',
        titleFa: 'ساخت اولین بنا',
        descriptionFa: context?.isBuildPlacementMode
          ? 'روی یکی از حلقه‌های سبز زمین کلیک کن.'
          : 'روی «ساخت بنا» کلیک کن و اولین بنای شهر را بساز.',
        controlHintsFa: [],
        escHintFa: null,
        primaryCtaLabelFa: 'مرحله بعد',
        canAutoAdvanceOnCanvasGesture: false,
      };
    }

    return {
      key: 'build',
      stepIndex: 2,
      targetId: 'btn-build',
      inputMode,
      visualMode: 'spotlight',
      titleFa: 'ساخت اولین بنا',
      descriptionFa: context?.isBuildPlacementMode
        ? 'روی یکی از حلقه‌های سبز زمین ضربه بزن.'
        : '«ساخت بنا» را لمس کن و اولین بنا را بساز.',
      controlHintsFa: [],
      escHintFa: null,
      primaryCtaLabelFa: 'مرحله بعد',
      canAutoAdvanceOnCanvasGesture: false,
    };
  }

  if (inputMode === 'desktop') {
    return {
      key: 'cards',
      stepIndex: 3,
      targetId: 'btn-cards',
      inputMode,
      visualMode: 'spotlight',
      titleFa: 'اولین کارت تصمیم',
      descriptionFa: context?.isCardsModalOpen
        ? 'یکی از دو کارت را انتخاب کن.'
        : 'روی «رویدادها» کلیک کن و اولین کارت تصمیم را بزن.',
      controlHintsFa: [],
      escHintFa: context?.isCardsModalOpen ? 'کلید Esc: بستن پنجره کارت‌ها' : null,
      primaryCtaLabelFa: 'پایان',
      canAutoAdvanceOnCanvasGesture: false,
    };
  }

  return {
    key: 'cards',
    stepIndex: 3,
    targetId: 'btn-cards',
    inputMode,
    visualMode: 'spotlight',
    titleFa: 'اولین کارت تصمیم',
    descriptionFa: context?.isCardsModalOpen
      ? 'یکی از دو کارت را لمس کن.'
      : '«رویدادها» را لمس کن و اولین کارت تصمیم را بزن.',
    controlHintsFa: [],
    escHintFa: null,
    primaryCtaLabelFa: 'پایان',
    canAutoAdvanceOnCanvasGesture: false,
  };
}

function sanitizeRect(rect: SpotlightRect | null | undefined, vw: number, vh: number): SpotlightRect | null {
  if (!rect || typeof rect !== 'object') return null;
  if (
    !Number.isFinite(rect.top) ||
    !Number.isFinite(rect.left) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height)
  ) {
    return null;
  }
  const width = Math.max(0, Math.min(vw, rect.width));
  const height = Math.max(0, Math.min(vh, rect.height));
  if (width <= 0 || height <= 0) return null;
  const left = clampFinite(rect.left, 0, Math.max(0, vw - width), 0);
  const top = clampFinite(rect.top, 0, Math.max(0, vh - height), 0);
  return {
    top,
    left,
    width,
    height,
    right: Math.min(vw, left + width),
    bottom: Math.min(vh, top + height),
  };
}

/**
 * Computes responsive, strictly viewport-clamped Spotlight cutout, tooltip card coordinates,
 * and directional arrow offset for both compact mobile (`360px–430px`) and desktop viewports.
 */
export function computeSpotlightLayout(input: SpotlightLayoutInput): SpotlightLayoutResult {
  const vw = clampFinite(input.viewportWidth, 280, 7680, 390);
  const vh = clampFinite(input.viewportHeight, 320, 4320, 844);
  const pad = clampFinite(input.padding ?? 8, 2, 24, 8);

  const safeTop = clampFinite(input.safeArea?.top ?? 0, 0, 120, 0);
  const safeBottom = clampFinite(input.safeArea?.bottom ?? 0, 0, 120, 0);
  const safeLeft = clampFinite(input.safeArea?.left ?? 0, 0, 120, 0);
  const safeRight = clampFinite(input.safeArea?.right ?? 0, 0, 120, 0);

  const edgeX = 12;
  const minLeft = safeLeft + edgeX;
  const maxRightEdge = vw - safeRight - edgeX;
  const availableWidth = Math.max(220, maxRightEdge - minLeft);
  const maxCardCap = vw >= 768 ? 360 : 336;
  const cardWidth = Math.min(maxCardCap, availableWidth);
  const maxCardLeft = Math.max(minLeft, maxRightEdge - cardWidth);

  const estCardHeight = clampFinite(input.cardHeightEstimate ?? 210, 120, Math.max(150, vh - 40), 210);
  const minTop = safeTop + 12;
  const maxCardTop = Math.max(minTop, vh - safeBottom - estCardHeight - 12);

  const safeTarget = sanitizeRect(input.targetRect, vw, vh);

  if (!safeTarget) {
    const centerLeft = clampFinite((vw - cardWidth) * 0.5, minLeft, maxCardLeft, minLeft);
    // Keep the center of the 3D planet open for camera orbit/zoom during Step 1
    const preferredBottomTop = vh - safeBottom - estCardHeight - (vw >= 768 ? 96 : 104);
    const clampedTop = clampFinite(preferredBottomTop, minTop, maxCardTop, minTop);
    return {
      viewportWidth: vw,
      viewportHeight: vh,
      hole: null,
      card: {
        width: cardWidth,
        left: centerLeft,
        top: clampedTop,
        placement: 'camera_stage',
      },
      arrow: {
        direction: 'none',
        offsetPx: Math.round(cardWidth * 0.5),
      },
    };
  }

  const holeLeft = Math.max(0, safeTarget.left - pad);
  const holeTop = Math.max(0, safeTarget.top - pad);
  const holeRight = Math.min(vw, safeTarget.right + pad);
  const holeBottom = Math.min(vh, safeTarget.bottom + pad);
  const hole: SpotlightRect = {
    top: holeTop,
    left: holeLeft,
    right: holeRight,
    bottom: holeBottom,
    width: Math.max(0, holeRight - holeLeft),
    height: Math.max(0, holeBottom - holeTop),
  };

  const targetCenterX = (safeTarget.left + safeTarget.right) * 0.5;
  const targetCenterY = (safeTarget.top + safeTarget.bottom) * 0.5;
  const gap = 14;

  const canPlaceRight =
    input.preferredPlacement === 'right' &&
    holeRight + gap + cardWidth <= maxRightEdge &&
    vw >= 640;

  if (canPlaceRight) {
    const left = clampFinite(holeRight + gap, minLeft, maxCardLeft, minLeft);
    const idealTop = targetCenterY - estCardHeight * 0.5;
    const top = clampFinite(idealTop, minTop, maxCardTop, minTop);
    const arrowOffsetPx = clampFinite(targetCenterY - top, 24, estCardHeight - 24, estCardHeight * 0.5);
    return {
      viewportWidth: vw,
      viewportHeight: vh,
      hole,
      card: {
        width: cardWidth,
        left,
        top,
        placement: 'right',
      },
      arrow: {
        direction: 'left',
        offsetPx: arrowOffsetPx,
      },
    };
  }

  const spaceAbove = holeTop - minTop - gap;
  const spaceBelow = vh - safeBottom - 12 - (holeBottom + gap);

  const placeAbove =
    input.preferredPlacement === 'top'
      ? spaceAbove >= estCardHeight || spaceAbove >= spaceBelow
      : input.preferredPlacement === 'bottom'
        ? !(spaceBelow >= estCardHeight || spaceBelow > spaceAbove)
        : spaceAbove >= estCardHeight || spaceAbove >= spaceBelow;

  const cardLeft = clampFinite(
    targetCenterX - cardWidth * 0.5,
    minLeft,
    maxCardLeft,
    minLeft,
  );
  const arrowOffsetPx = clampFinite(
    targetCenterX - cardLeft,
    22,
    Math.max(22, cardWidth - 22),
    cardWidth * 0.5,
  );

  if (placeAbove) {
    const rawTop = holeTop - gap - estCardHeight;
    const top = clampFinite(rawTop, minTop, maxCardTop, minTop);
    return {
      viewportWidth: vw,
      viewportHeight: vh,
      hole,
      card: {
        width: cardWidth,
        left: cardLeft,
        top,
        placement: 'top',
      },
      arrow: {
        direction: 'down',
        offsetPx: arrowOffsetPx,
      },
    };
  }

  const rawTop = holeBottom + gap;
  const top = clampFinite(rawTop, minTop, maxCardTop, minTop);
  return {
    viewportWidth: vw,
    viewportHeight: vh,
    hole,
    card: {
      width: cardWidth,
      left: cardLeft,
      top,
      placement: 'bottom',
    },
    arrow: {
      direction: 'up',
      offsetPx: arrowOffsetPx,
    },
  };
}

export function createInitialTutorialSessionState(options: {
  readonly isInitiallyDone: boolean;
  readonly storedStepIndex?: number;
  readonly baselineBuiltPlotsCount?: number;
  readonly baselineCardIndex?: number;
}): TutorialSessionState {
  const safeStored =
    typeof options.storedStepIndex === 'number' &&
    Number.isInteger(options.storedStepIndex) &&
    options.storedStepIndex >= 0 &&
    options.storedStepIndex < SPOTLIGHT_TUTORIAL_STEP_COUNT
      ? options.storedStepIndex
      : 0;

  return {
    stepIndex: options.isInitiallyDone ? SPOTLIGHT_TUTORIAL_STEP_COUNT : safeStored,
    isDismissed: Boolean(options.isInitiallyDone),
    isReplay: false,
    baselineBuiltPlotsCount: sanitizeNonNegativeFinite(options.baselineBuiltPlotsCount, 0),
    baselineCardIndex: sanitizeNonNegativeFinite(options.baselineCardIndex, 0),
  };
}

/**
 * Starts a replay of the 4-step Start Guide from Settings/Help on any platform and at any level
 * WITHOUT mutating or resetting the player's GameSave progression.
 */
export function beginTutorialReplayFromSettings(
  currentSave: Pick<GameSave, 'schemaVersion' | 'id' | 'playerLevel' | 'tutorialCompleted'>,
  currentSnapshot: {
    readonly builtPlotsCount: number;
    readonly cardIndex: number;
  },
): {
  readonly session: TutorialSessionState;
  readonly saveUntouchedCheck: {
    readonly schemaVersion: number | undefined;
    readonly saveId: string;
    readonly tutorialCompleted: boolean | undefined;
    readonly playerLevel: number | undefined;
  };
} {
  return {
    session: {
      stepIndex: 0,
      isDismissed: false,
      isReplay: true,
      baselineBuiltPlotsCount: sanitizeNonNegativeFinite(currentSnapshot.builtPlotsCount, 0),
      baselineCardIndex: sanitizeNonNegativeFinite(currentSnapshot.cardIndex, 0),
    },
    saveUntouchedCheck: {
      schemaVersion: currentSave.schemaVersion,
      saveId: currentSave.id,
      tutorialCompleted: currentSave.tutorialCompleted,
      playerLevel: currentSave.playerLevel,
    },
  };
}

export function shouldShowStartTutorial(
  session: TutorialSessionState,
  options: {
    readonly isGenesisPlaying: boolean;
    readonly isInteractiveGuideOpen: boolean;
    readonly playerLevel: number;
  },
): boolean {
  if (options.isGenesisPlaying || options.isInteractiveGuideOpen) {
    return false;
  }
  if (session.isDismissed) {
    return false;
  }
  if (session.stepIndex < 0 || session.stepIndex >= SPOTLIGHT_TUTORIAL_STEP_COUNT) {
    return false;
  }
  if (session.isReplay) {
    return true;
  }
  const safeLevel = Math.max(1, Math.floor(sanitizeNonNegativeFinite(options.playerLevel, 1)));
  return safeLevel <= 2;
}

export function advanceTutorialSessionStep(session: TutorialSessionState): TutorialSessionState {
  const nextStep = session.stepIndex + 1;
  if (!Number.isFinite(nextStep) || nextStep >= SPOTLIGHT_TUTORIAL_STEP_COUNT) {
    return {
      ...session,
      stepIndex: SPOTLIGHT_TUTORIAL_STEP_COUNT,
      isDismissed: true,
      isReplay: false,
    };
  }
  return {
    ...session,
    stepIndex: Math.max(0, Math.floor(nextStep)),
  };
}

export function dismissTutorialSession(session: TutorialSessionState): TutorialSessionState {
  return {
    ...session,
    stepIndex: SPOTLIGHT_TUTORIAL_STEP_COUNT,
    isDismissed: true,
    isReplay: false,
  };
}
