export type SpotlightTutorialStepId =
  | 'planet_controls'
  | 'terraform_planet'
  | 'build_first_building'
  | 'first_decision';

export type SpotlightTutorialTargetId =
  | 'planet-canvas'
  | 'btn-terraform'
  | 'btn-build'
  | 'btn-cards';

export type SpotlightTutorialAction =
  | 'planet_rotated'
  | 'step1_ack'
  | 'terraforming_sculpted'
  | 'building_constructed'
  | 'card_decision_made'
  | 'fallback_advance'
  | 'dismiss_step'
  | 'skip'
  | 'dismiss_celebration';

export interface SpotlightTutorialStepSpec {
  readonly stepIndex: number;
  readonly id: SpotlightTutorialStepId;
  readonly targetId: SpotlightTutorialTargetId;
  readonly stepBadgeFa: string;
  readonly titleFa: string;
  readonly shortTextFa: string;
  readonly activeSubTextFa?: string;
  readonly fallbackActionLabelFa: string;
}

export interface SpotlightTutorialState {
  readonly saveId: string;
  readonly active: boolean;
  readonly currentStepIndex: number;
  readonly showCelebration: boolean;
  readonly completed: boolean;
  readonly skipped: boolean;
  readonly isLegacyBypassed: boolean;
  readonly completedStepIds: readonly SpotlightTutorialStepId[];
  readonly dismissedStepIds?: readonly SpotlightTutorialStepId[];
  readonly updatedAtIso: string;
}

export interface SpotlightLegacyCheckSaveLike {
  readonly id?: string;
  readonly tutorialCompleted?: boolean;
  readonly totalActions?: number;
  readonly playerLevel?: number;
  readonly houseUpgradeLevel?: number;
  readonly villagePlots?: readonly unknown[];
  readonly clearedDungeons?: readonly unknown[];
  readonly colonies?: readonly unknown[];
  readonly heroes?: readonly unknown[];
  readonly terraforming?: { readonly revision?: number } | null;
  readonly planet?: {
    readonly year?: number;
    readonly era?: number;
  } | null;
  readonly ownedPlanets?: Record<
    string,
    | {
        readonly villagePlots?: readonly unknown[];
        readonly houseUpgradeLevel?: number;
      }
    | undefined
  >;
}

export interface SpotlightRectInput {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
  readonly right?: number;
  readonly bottom?: number;
}

export interface SpotlightHoleRect {
  readonly top: number;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface SpotlightCoachBoxLayout {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly arrowDirection: 'up' | 'down' | 'none';
  readonly arrowCenterOffsetPx: number;
}

export interface SpotlightOverlayLayout {
  readonly hasTargetHole: boolean;
  readonly hole: SpotlightHoleRect | null;
  readonly coachBox: SpotlightCoachBoxLayout;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

export const SPOTLIGHT_TUTORIAL_STORAGE_PREFIX = 'takvin_spotlight_tutorial_';
export const SPOTLIGHT_SKIP_BUTTON_LABEL_FA = 'رد کردن آموزش';
export const SPOTLIGHT_DISMISS_TIP_LABEL_FA = 'بستن این نکته';
export const SPOTLIGHT_CELEBRATION_TEXT_FA =
  'آفرین! سیاره‌ات زنده شد؛ دکمه‌های بعدی کم‌کم باز می‌شوند';

export const SPOTLIGHT_TUTORIAL_STEPS: readonly SpotlightTutorialStepSpec[] = Object.freeze([
  Object.freeze({
    stepIndex: 0,
    id: 'planet_controls',
    targetId: 'planet-canvas',
    stepBadgeFa: '۱ از ۴',
    titleFa: 'کنترل سیاره',
    shortTextFa: 'با یک انگشت بچرخان، با دو انگشت زوم کن',
    fallbackActionLabelFa: 'فهمیدم',
  }),
  Object.freeze({
    stepIndex: 1,
    id: 'terraform_planet',
    targetId: 'btn-terraform',
    stepBadgeFa: '۲ از ۴',
    titleFa: 'شکل‌دهی سیاره',
    shortTextFa: 'اینجا بزن و با انگشت روی سیاره بکش',
    activeSubTextFa: 'با انگشت روی سیاره بکش تا تغییر کند',
    fallbackActionLabelFa: 'شروع شکل‌دهی',
  }),
  Object.freeze({
    stepIndex: 2,
    id: 'build_first_building',
    targetId: 'btn-build',
    stepBadgeFa: '۳ از ۴',
    titleFa: 'ساخت اولین بنا',
    shortTextFa: 'اینجا بزن و اولین خانه شهر را بساز',
    fallbackActionLabelFa: 'ساخت اولین بنا',
  }),
  Object.freeze({
    stepIndex: 3,
    id: 'first_decision',
    targetId: 'btn-cards',
    stepBadgeFa: '۴ از ۴',
    titleFa: 'اولین تصمیم',
    shortTextFa: 'کارت رویداد را بزن و اولین تصمیم را بگیر',
    fallbackActionLabelFa: 'باز کردن کارت',
  }),
]);

export const SPOTLIGHT_TOTAL_STEPS = SPOTLIGHT_TUTORIAL_STEPS.length;

const VALID_STEP_IDS: readonly SpotlightTutorialStepId[] = [
  'planet_controls',
  'terraform_planet',
  'build_first_building',
  'first_decision',
];

function sanitizeSaveId(saveId: unknown): string {
  if (typeof saveId === 'string') {
    const trimmed = saveId.trim();
    if (trimmed.length > 0) {
      return trimmed.slice(0, 128);
    }
  }
  return 'default';
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (max < min) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function safeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}

function safeIsoNow(nowIso?: string): string {
  if (typeof nowIso === 'string' && nowIso.trim().length > 0) {
    return nowIso.trim();
  }
  return new Date().toISOString();
}

export function getSpotlightTutorialStorageKey(saveId: string): string {
  return `${SPOTLIGHT_TUTORIAL_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function getSpotlightStepSpec(stepIndex: number): SpotlightTutorialStepSpec | null {
  if (typeof stepIndex !== 'number' || !Number.isFinite(stepIndex)) {
    return null;
  }
  const idx = Math.floor(stepIndex);
  if (idx < 0 || idx >= SPOTLIGHT_TUTORIAL_STEPS.length) {
    return null;
  }
  return SPOTLIGHT_TUTORIAL_STEPS[idx] ?? null;
}

/**
 * تشخیص سیوهای قدیمی یا سیوهایی که از قبل پیشرفت داشته‌اند
 * تا آموزش نورمتمرکز به‌صورت خودکار برای بازیکنان قدیمی باز نشود.
 */
export function hasLegacyGameSaveProgress(
  save: SpotlightLegacyCheckSaveLike | null | undefined,
): boolean {
  if (!save || typeof save !== 'object') {
    return false;
  }
  if (save.tutorialCompleted === true) {
    return true;
  }
  if (safeNonNegativeInt(save.totalActions, 0) > 0) {
    return true;
  }
  if (safeNonNegativeInt(save.playerLevel, 1) > 1) {
    return true;
  }
  if (safeNonNegativeInt(save.houseUpgradeLevel, 1) > 1) {
    return true;
  }
  if (Array.isArray(save.villagePlots) && save.villagePlots.length > 0) {
    return true;
  }
  if (Array.isArray(save.clearedDungeons) && save.clearedDungeons.length > 0) {
    return true;
  }
  if (Array.isArray(save.colonies) && save.colonies.length > 0) {
    return true;
  }
  if (Array.isArray(save.heroes) && save.heroes.length > 1) {
    return true;
  }
  if (save.planet && typeof save.planet === 'object') {
    if (safeNonNegativeInt(save.planet.year, 1) > 2) {
      return true;
    }
    if (safeNonNegativeInt(save.planet.era, 1) > 1) {
      return true;
    }
  }
  if (save.terraforming && typeof save.terraforming === 'object') {
    if (safeNonNegativeInt(save.terraforming.revision, 0) > 0) {
      return true;
    }
  }
  if (save.ownedPlanets && typeof save.ownedPlanets === 'object') {
    for (const owned of Object.values(save.ownedPlanets)) {
      if (!owned || typeof owned !== 'object') continue;
      if (Array.isArray(owned.villagePlots) && owned.villagePlots.length > 0) {
        return true;
      }
      if (safeNonNegativeInt(owned.houseUpgradeLevel, 1) > 1) {
        return true;
      }
    }
  }
  return false;
}

export function initSpotlightTutorialState(params: {
  readonly save: SpotlightLegacyCheckSaveLike;
  readonly persistedState?: SpotlightTutorialState | null;
  readonly legacyDoneFlag?: boolean;
  readonly nowIso?: string;
}): SpotlightTutorialState {
  const saveId = sanitizeSaveId(params.save?.id);
  const timestamp = safeIsoNow(params.nowIso);

  if (params.legacyDoneFlag === true || params.save?.tutorialCompleted === true) {
    return {
      saveId,
      active: false,
      currentStepIndex: SPOTLIGHT_TOTAL_STEPS,
      showCelebration: false,
      completed: true,
      skipped: false,
      isLegacyBypassed: true,
      completedStepIds: [...VALID_STEP_IDS],
      updatedAtIso: timestamp,
    };
  }

  const persisted = params.persistedState;
  if (persisted && persisted.saveId === saveId) {
    if (persisted.completed || persisted.skipped) {
      return {
        ...persisted,
        saveId,
        active: false,
        showCelebration: false,
        currentStepIndex: SPOTLIGHT_TOTAL_STEPS,
      };
    }

    const clampedStep = Math.floor(
      clampFinite(persisted.currentStepIndex, 0, SPOTLIGHT_TOTAL_STEPS - 1, 0),
    );
    return {
      saveId,
      active: true,
      currentStepIndex: clampedStep,
      showCelebration: false,
      completed: false,
      skipped: false,
      isLegacyBypassed: false,
      completedStepIds: Array.isArray(persisted.completedStepIds)
        ? persisted.completedStepIds.filter((id) => VALID_STEP_IDS.includes(id))
        : [],
      dismissedStepIds: Array.isArray(persisted.dismissedStepIds)
        ? persisted.dismissedStepIds.filter((id) => VALID_STEP_IDS.includes(id))
        : [],
      updatedAtIso: persisted.updatedAtIso || timestamp,
    };
  }

  if (hasLegacyGameSaveProgress(params.save)) {
    return {
      saveId,
      active: false,
      currentStepIndex: SPOTLIGHT_TOTAL_STEPS,
      showCelebration: false,
      completed: false,
      skipped: false,
      isLegacyBypassed: true,
      completedStepIds: [],
      updatedAtIso: timestamp,
    };
  }

  return {
    saveId,
    active: true,
    currentStepIndex: 0,
    showCelebration: false,
    completed: false,
    skipped: false,
    isLegacyBypassed: false,
    completedStepIds: [],
    updatedAtIso: timestamp,
  };
}

export function reduceSpotlightTutorialState(
  state: SpotlightTutorialState,
  action: SpotlightTutorialAction,
  nowIso?: string,
): SpotlightTutorialState {
  const timestamp = safeIsoNow(nowIso);

  if (action === 'dismiss_celebration') {
    if (!state.showCelebration) {
      return state;
    }
    return {
      ...state,
      showCelebration: false,
      updatedAtIso: timestamp,
    };
  }

  if (action === 'skip') {
    if (state.skipped && !state.active) {
      return state;
    }
    return {
      ...state,
      active: false,
      currentStepIndex: SPOTLIGHT_TOTAL_STEPS,
      showCelebration: false,
      completed: true,
      skipped: true,
      updatedAtIso: timestamp,
    };
  }

  if (!state.active || state.completed || state.skipped) {
    return state;
  }

  const currentStep = getSpotlightStepSpec(state.currentStepIndex);
  if (!currentStep) {
    return {
      ...state,
      active: false,
      currentStepIndex: SPOTLIGHT_TOTAL_STEPS,
      completed: true,
      updatedAtIso: timestamp,
    };
  }

  // Dismiss only the currently visible tip WITHOUT skipping the entire tutorial.
  if (action === 'dismiss_step') {
    const prevDismissed = Array.isArray(state.dismissedStepIds)
      ? state.dismissedStepIds
      : [];
    if (prevDismissed.includes(currentStep.id)) {
      return state;
    }
    return {
      ...state,
      dismissedStepIds: [...prevDismissed, currentStep.id],
      updatedAtIso: timestamp,
    };
  }

  let shouldAdvance = false;
  if (action === 'fallback_advance') {
    shouldAdvance = true;
  } else if (currentStep.id === 'planet_controls') {
    shouldAdvance = action === 'planet_rotated' || action === 'step1_ack';
  } else if (currentStep.id === 'terraform_planet') {
    shouldAdvance = action === 'terraforming_sculpted';
  } else if (currentStep.id === 'build_first_building') {
    shouldAdvance = action === 'building_constructed';
  } else if (currentStep.id === 'first_decision') {
    shouldAdvance = action === 'card_decision_made';
  }

  if (!shouldAdvance) {
    return state;
  }

  const nextCompletedIds = state.completedStepIds.includes(currentStep.id)
    ? state.completedStepIds
    : [...state.completedStepIds, currentStep.id];

  const nextStepIndex = state.currentStepIndex + 1;
  if (nextStepIndex >= SPOTLIGHT_TOTAL_STEPS) {
    return {
      ...state,
      active: false,
      currentStepIndex: SPOTLIGHT_TOTAL_STEPS,
      showCelebration: true,
      completed: true,
      skipped: false,
      completedStepIds: nextCompletedIds,
      updatedAtIso: timestamp,
    };
  }

  return {
    ...state,
    active: true,
    currentStepIndex: nextStepIndex,
    showCelebration: false,
    completed: false,
    skipped: false,
    completedStepIds: nextCompletedIds,
    updatedAtIso: timestamp,
  };
}

export function resolveSpotlightOverlayLayout(params: {
  readonly targetRect: SpotlightRectInput | null | undefined;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly paddingPx?: number;
  readonly safeTopPx?: number;
  readonly safeBottomPx?: number;
}): SpotlightOverlayLayout {
  const viewportWidth = clampFinite(params.viewportWidth, 280, 4096, 390);
  const viewportHeight = clampFinite(params.viewportHeight, 320, 4096, 844);
  const paddingPx = clampFinite(params.paddingPx ?? 8, 0, 32, 8);
  const safeTopPx = clampFinite(params.safeTopPx ?? 0, 0, 160, 0);
  const safeBottomPx = clampFinite(params.safeBottomPx ?? 0, 0, 160, 0);

  const boxWidth = Math.min(340, Math.max(236, viewportWidth - 24));
  const estimatedBoxHeight = 84;
  const minBoxTop = safeTopPx + 58;
  const maxBoxTop = Math.max(minBoxTop, viewportHeight - safeBottomPx - estimatedBoxHeight - 12);

  const rawRect = params.targetRect;
  const hasFiniteRect =
    rawRect !== null &&
    rawRect !== undefined &&
    Number.isFinite(rawRect.top) &&
    Number.isFinite(rawRect.left) &&
    Number.isFinite(rawRect.width) &&
    Number.isFinite(rawRect.height) &&
    rawRect.width > 1 &&
    rawRect.height > 1;

  if (!hasFiniteRect || !rawRect) {
    return {
      hasTargetHole: false,
      hole: null,
      coachBox: {
        left: Math.round((viewportWidth - boxWidth) * 0.5),
        top: Math.round(clampFinite(viewportHeight * 0.42, minBoxTop, maxBoxTop, minBoxTop)),
        width: boxWidth,
        arrowDirection: 'none',
        arrowCenterOffsetPx: Math.round(boxWidth * 0.5),
      },
      viewportWidth,
      viewportHeight,
    };
  }

  const rawRight =
    typeof rawRect.right === 'number' && Number.isFinite(rawRect.right)
      ? rawRect.right
      : rawRect.left + rawRect.width;
  const rawBottom =
    typeof rawRect.bottom === 'number' && Number.isFinite(rawRect.bottom)
      ? rawRect.bottom
      : rawRect.top + rawRect.height;

  const holeLeft = clampFinite(rawRect.left - paddingPx, 0, viewportWidth, 0);
  const holeTop = clampFinite(rawRect.top - paddingPx, 0, viewportHeight, 0);
  const holeRight = clampFinite(rawRight + paddingPx, holeLeft, viewportWidth, holeLeft);
  const holeBottom = clampFinite(rawBottom + paddingPx, holeTop, viewportHeight, holeTop);
  const holeWidth = Math.max(0, holeRight - holeLeft);
  const holeHeight = Math.max(0, holeBottom - holeTop);

  if (holeWidth < 4 || holeHeight < 4) {
    return {
      hasTargetHole: false,
      hole: null,
      coachBox: {
        left: Math.round((viewportWidth - boxWidth) * 0.5),
        top: Math.round(clampFinite(viewportHeight * 0.42, minBoxTop, maxBoxTop, minBoxTop)),
        width: boxWidth,
        arrowDirection: 'none',
        arrowCenterOffsetPx: Math.round(boxWidth * 0.5),
      },
      viewportWidth,
      viewportHeight,
    };
  }

  const holeCenterX = holeLeft + holeWidth * 0.5;
  const boxLeft = Math.round(
    clampFinite(holeCenterX - boxWidth * 0.5, 12, Math.max(12, viewportWidth - boxWidth - 12), 12),
  );
  const arrowCenterOffsetPx = Math.round(
    clampFinite(holeCenterX - boxLeft, 22, Math.max(22, boxWidth - 22), boxWidth * 0.5),
  );

  const spaceAbove = holeTop - minBoxTop;
  const spaceBelow = viewportHeight - safeBottomPx - holeBottom - 12;
  const placeAbove = spaceAbove >= estimatedBoxHeight + 16 || spaceAbove >= spaceBelow;

  const rawTop = placeAbove
    ? holeTop - estimatedBoxHeight - 16
    : holeBottom + 16;
  const boxTop = Math.round(clampFinite(rawTop, minBoxTop, maxBoxTop, minBoxTop));

  return {
    hasTargetHole: true,
    hole: {
      top: Math.round(holeTop),
      left: Math.round(holeLeft),
      right: Math.round(holeRight),
      bottom: Math.round(holeBottom),
      width: Math.round(holeWidth),
      height: Math.round(holeHeight),
    },
    coachBox: {
      left: boxLeft,
      top: boxTop,
      width: boxWidth,
      arrowDirection: placeAbove ? 'down' : 'up',
      arrowCenterOffsetPx,
    },
    viewportWidth,
    viewportHeight,
  };
}

export function loadSpotlightTutorialState(saveId: string): SpotlightTutorialState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const cleanId = sanitizeSaveId(saveId);
    const raw = window.localStorage.getItem(getSpotlightTutorialStorageKey(cleanId));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<SpotlightTutorialState> | null;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    if (typeof parsed.saveId === 'string' && parsed.saveId.trim() !== cleanId) {
      return null;
    }

    const completed = Boolean(parsed.completed);
    const skipped = Boolean(parsed.skipped);
    const isLegacyBypassed = Boolean(parsed.isLegacyBypassed);
    const currentStepIndex = completed || skipped
      ? SPOTLIGHT_TOTAL_STEPS
      : Math.floor(
          clampFinite(
            typeof parsed.currentStepIndex === 'number' ? parsed.currentStepIndex : 0,
            0,
            SPOTLIGHT_TOTAL_STEPS - 1,
            0,
          ),
        );

    return {
      saveId: cleanId,
      active: !completed && !skipped && !isLegacyBypassed && Boolean(parsed.active ?? true),
      currentStepIndex,
      showCelebration: false,
      completed,
      skipped,
      isLegacyBypassed,
      completedStepIds: Array.isArray(parsed.completedStepIds)
        ? parsed.completedStepIds.filter((id): id is SpotlightTutorialStepId =>
            VALID_STEP_IDS.includes(id as SpotlightTutorialStepId),
          )
        : [],
      dismissedStepIds: Array.isArray(parsed.dismissedStepIds)
        ? parsed.dismissedStepIds.filter((id): id is SpotlightTutorialStepId =>
            VALID_STEP_IDS.includes(id as SpotlightTutorialStepId),
          )
        : [],
      updatedAtIso:
        typeof parsed.updatedAtIso === 'string' && parsed.updatedAtIso.trim().length > 0
          ? parsed.updatedAtIso
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveSpotlightTutorialState(state: SpotlightTutorialState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const cleanId = sanitizeSaveId(state.saveId);
    const payload: SpotlightTutorialState = {
      ...state,
      saveId: cleanId,
      showCelebration: false,
    };
    window.localStorage.setItem(
      getSpotlightTutorialStorageKey(cleanId),
      JSON.stringify(payload),
    );
  } catch {
    // Ignore storage quota or restricted-privacy errors
  }
}

export function clearSpotlightTutorialState(saveId: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.removeItem(getSpotlightTutorialStorageKey(saveId));
  } catch {
    // Ignore storage errors
  }
}
