/**
 * Pure, deterministic, SSR/test-safe Interactive Panel Tour engine
 * for «تکوین: معمار سیارات».
 *
 * Design guarantees:
 * - Zero side effects on import; zero mandatory `window`/`document`/`WebGL` dependencies.
 * - Filters strictly to visible & unlocked panels (never shows locked panels).
 * - Persists completion per `saveId` with `schemaVersion: 2` compatibility.
 * - Coordinates with the existing 4-step Spotlight tutorial (`FtueCoachOverlay`)
 *   so two dimmed overlays never stack simultaneously.
 */

import type { ProgressivePanelId } from './progressiveUnlockEngine';

export const PANEL_TOUR_SCHEMA_VERSION = 2 as const;
export const PANEL_TOUR_STORAGE_PREFIX = 'takvin_panel_tour_';
export const PANEL_TOUR_SCRIM_COLOR = 'rgba(0, 0, 0, 0.65)';
export const PANEL_TOUR_HELP_LABEL_FA = 'معرفی پنل‌ها';

export type PanelTourTargetId =
  | 'btn-cards'
  | 'btn-build'
  | 'btn-terraform'
  | 'btn-iranshahr-geo'
  | 'btn-planet'
  | 'btn-map'
  | 'btn-army'
  | 'btn-battle'
  | 'btn-dungeon'
  | 'btn-hell'
  | 'btn-quests';

export interface PanelTourStepSpec {
  readonly id: PanelTourTargetId;
  readonly targetId: PanelTourTargetId;
  readonly panelKey: ProgressivePanelId;
  readonly titleFa: string;
  readonly descriptionFa: string;
}

export interface PanelTourPersistedState {
  readonly schemaVersion: typeof PANEL_TOUR_SCHEMA_VERSION;
  readonly saveId: string;
  readonly completed: boolean;
  readonly updatedAtIso: string;
}

export interface PanelTourState {
  readonly saveId: string;
  readonly isOpen: boolean;
  readonly currentIndex: number;
  readonly steps: readonly PanelTourStepSpec[];
  readonly completed: boolean;
}

export type PanelTourAction =
  | { readonly type: 'open'; readonly steps: readonly PanelTourStepSpec[] }
  | { readonly type: 'next' }
  | { readonly type: 'prev' }
  | { readonly type: 'close'; readonly markCompleted?: boolean };

export interface PanelTourRect {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
  readonly right?: number;
  readonly bottom?: number;
}

export interface PanelTourHoleRect {
  readonly top: number;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface PanelTourCardLayout {
  readonly hasTargetHole: boolean;
  readonly hole: PanelTourHoleRect | null;
  readonly cardLeft: number;
  readonly cardTop: number;
  readonly cardWidth: number;
  readonly arrowDirection: 'up' | 'down' | 'none';
  readonly arrowCenterOffsetPx: number;
}

export const PANEL_TOUR_SPECS: readonly PanelTourStepSpec[] = Object.freeze([
  Object.freeze({
    id: 'btn-cards',
    targetId: 'btn-cards',
    panelKey: 'cards',
    titleFa: 'رویدادها و کارت‌ها',
    descriptionFa: 'تصمیم‌های داستانی و رخدادهای سیاره را از اینجا انتخاب کن. هر تصمیم روی رشد، آرامش و منابع شهر اثر می‌گذارد.',
  }),
  Object.freeze({
    id: 'btn-build',
    targetId: 'btn-build',
    panelKey: 'build',
    titleFa: 'ساخت بنا',
    descriptionFa: 'برای ساخت خانه، مزرعه، نانوایی و آسیاب آبی اینجا را بزن. پس از انتخاب، روی حلقه‌های سبز زمین کلیک یا لمس کن.',
  }),
  Object.freeze({
    id: 'btn-terraform',
    targetId: 'btn-terraform',
    panelKey: 'terraforming',
    titleFa: 'شکل‌دهی زمین',
    descriptionFa: 'زمین سیاره را با ابزارهای بلندی، حفر و چشمه به دلخواه تغییر بده. هر قلم را انتخاب کن و روی سطح بکش.',
  }),
  Object.freeze({
    id: 'btn-iranshahr-geo',
    targetId: 'btn-iranshahr-geo',
    panelKey: 'iran_shahr_geography',
    titleFa: 'جغرافیای ایران‌شهر',
    descriptionFa: 'نقشه اقلیم‌ها، سازه‌های تاریخی و رویدادهای ادبی ایران‌شهر را از این بخش مدیریت کن.',
  }),
  Object.freeze({
    id: 'btn-planet',
    targetId: 'btn-planet',
    panelKey: 'planet',
    titleFa: 'مدیریت سیاره',
    descriptionFa: 'وضعیت کلی جمعیت، ذخیره غذا و انرژی، بناهای فعال و سیاهچال‌های سیاره را یکجا ببین.',
  }),
  Object.freeze({
    id: 'btn-map',
    targetId: 'btn-map',
    panelKey: 'galaxy',
    titleFa: 'نقشه کهکشان',
    descriptionFa: 'سیاره‌های همسایه، مستعمرات و ناوگان فضایی را از اینجا بررسی و مدیریت کن.',
  }),
  Object.freeze({
    id: 'btn-army',
    targetId: 'btn-army',
    panelKey: 'army',
    titleFa: 'ارتش و قهرمانان',
    descriptionFa: 'قهرمانان و نیروهای نظامی را آموزش بده و برای نبردها و مأموریت‌ها آماده کن.',
  }),
  Object.freeze({
    id: 'btn-battle',
    targetId: 'btn-battle',
    panelKey: 'battle',
    titleFa: 'نبرد',
    descriptionFa: 'برای رویارویی با دشمنان و کسب غنیمت و اعتبار به میدان نبرد وارد شو.',
  }),
  Object.freeze({
    id: 'btn-dungeon',
    targetId: 'btn-dungeon',
    panelKey: 'dungeon',
    titleFa: 'سیاهچال',
    descriptionFa: 'با قهرمانانت وارد سیاهچال شو، هیولاها را شکست بده و گنج‌های ارزشمند پیدا کن.',
  }),
  Object.freeze({
    id: 'btn-hell',
    targetId: 'btn-hell',
    panelKey: 'hell',
    titleFa: 'جهنم',
    descriptionFa: 'طبقات عمیق و چالش‌برانگیز جهنم را برای پاداش‌های کمیاب و افتخار فتح کن.',
  }),
  Object.freeze({
    id: 'btn-quests',
    targetId: 'btn-quests',
    panelKey: 'quests',
    titleFa: 'چالش‌ها و جوایز',
    descriptionFa: 'مأموریت‌های روزانه و دستاوردها را اینجا ببین و پاداش‌هایت را دریافت کن.',
  }),
]);

function sanitizeSaveId(saveId: unknown): string {
  if (typeof saveId === 'string') {
    const trimmed = saveId.trim();
    if (trimmed.length > 0) {
      return trimmed.slice(0, 128);
    }
  }
  return 'default';
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

export function getPanelTourStorageKey(saveId: string): string {
  return `${PANEL_TOUR_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

/**
 * Filters the master tour catalog strictly to panels that are currently unlocked
 * and (when provided) actually mounted/visible on screen.
 */
export function buildVisiblePanelTourSteps(options: {
  readonly visiblePanels?: Partial<Record<ProgressivePanelId, boolean>> | null;
  readonly isIranShahrActive?: boolean;
  readonly hasDungeonTarget?: boolean;
  readonly availableTargetIds?: ReadonlySet<string> | readonly string[] | null;
}): readonly PanelTourStepSpec[] {
  const visibleMap = options.visiblePanels ?? null;
  const availableSet =
    options.availableTargetIds instanceof Set
      ? options.availableTargetIds
      : Array.isArray(options.availableTargetIds)
        ? new Set(options.availableTargetIds)
        : null;

  const result: PanelTourStepSpec[] = [];
  for (let i = 0; i < PANEL_TOUR_SPECS.length; i += 1) {
    const spec = PANEL_TOUR_SPECS[i];

    // Special visibility rules matching CityBottomCategoryDock
    if (spec.panelKey === 'iran_shahr_geography' && !options.isIranShahrActive) {
      continue;
    }
    if (spec.panelKey === 'dungeon' && options.hasDungeonTarget === false) {
      continue;
    }

    if (visibleMap) {
      const isUnlocked = Boolean(visibleMap[spec.panelKey]);
      if (!isUnlocked) {
        continue;
      }
    } else if (spec.panelKey !== 'cards' && spec.panelKey !== 'build' && spec.panelKey !== 'terraforming') {
      continue;
    }

    if (availableSet !== null && !availableSet.has(spec.targetId)) {
      continue;
    }

    result.push(spec);
  }

  return result;
}

/**
 * Pure coordination guard so the Interactive Panel Tour never overlaps
 * the 4-step Spotlight FTUE overlay or full-screen scenes/modals.
 */
export function shouldAutoStartPanelTour(params: {
  readonly isCompleted: boolean;
  readonly isFirstEntryEligible: boolean;
  readonly isSpotlightFtueVisible: boolean;
  readonly isAnyModalOpen: boolean;
  readonly isTerraformingActive: boolean;
  readonly isGenesisPlaying: boolean;
  readonly isZenMode: boolean;
  readonly isPhotoModeActive?: boolean;
  readonly visibleStepsCount: number;
}): boolean {
  if (params.isCompleted) return false;
  if (!params.isFirstEntryEligible) return false;
  if (params.isSpotlightFtueVisible) return false;
  if (params.isAnyModalOpen) return false;
  if (params.isTerraformingActive) return false;
  if (params.isGenesisPlaying) return false;
  if (params.isZenMode) return false;
  if (params.isPhotoModeActive) return false;
  if (!Number.isFinite(params.visibleStepsCount) || params.visibleStepsCount <= 0) {
    return false;
  }
  return true;
}

export function createInitialPanelTourState(
  saveId: string,
  completed: boolean,
): PanelTourState {
  return {
    saveId: sanitizeSaveId(saveId),
    isOpen: false,
    currentIndex: 0,
    steps: [],
    completed: Boolean(completed),
  };
}

export function reducePanelTourState(
  state: PanelTourState,
  action: PanelTourAction,
): PanelTourState {
  if (action.type === 'open') {
    if (!Array.isArray(action.steps) || action.steps.length === 0) {
      return {
        ...state,
        isOpen: false,
        currentIndex: 0,
        steps: [],
      };
    }
    return {
      ...state,
      isOpen: true,
      currentIndex: 0,
      steps: action.steps,
    };
  }

  if (action.type === 'close') {
    return {
      ...state,
      isOpen: false,
      currentIndex: 0,
      completed: action.markCompleted ? true : state.completed,
    };
  }

  if (!state.isOpen || state.steps.length === 0) {
    return state;
  }

  const safeIndex = Math.floor(
    clampFinite(state.currentIndex, 0, Math.max(0, state.steps.length - 1), 0),
  );

  if (action.type === 'prev') {
    return {
      ...state,
      currentIndex: Math.max(0, safeIndex - 1),
    };
  }

  if (action.type === 'next') {
    if (safeIndex + 1 >= state.steps.length) {
      return {
        ...state,
        isOpen: false,
        currentIndex: 0,
        completed: true,
      };
    }
    return {
      ...state,
      currentIndex: safeIndex + 1,
    };
  }

  return state;
}

export function formatPanelTourStepBadgeFa(currentIndex: number, totalSteps: number): string {
  const safeTotal = Math.max(1, Math.floor(clampFinite(totalSteps, 1, 999, 1)));
  const safeCurrent = Math.floor(clampFinite(currentIndex, 0, safeTotal - 1, 0)) + 1;
  return `${safeCurrent.toLocaleString('fa-IR')} از ${safeTotal.toLocaleString('fa-IR')}`;
}

/**
 * Pure responsive layout calculator for the spotlight hole and RTL explanation card.
 * Keeps card clamped inside safe viewport margins on 360px–430px mobile and desktop.
 */
export function resolvePanelTourCardLayout(params: {
  readonly targetRect: PanelTourRect | null | undefined;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly paddingPx?: number;
  readonly safeTopPx?: number;
  readonly safeBottomPx?: number;
  readonly estimatedCardHeightPx?: number;
}): PanelTourCardLayout {
  const vw = clampFinite(params.viewportWidth, 280, 4096, 390);
  const vh = clampFinite(params.viewportHeight, 320, 4096, 844);
  const pad = clampFinite(params.paddingPx ?? 6, 0, 24, 6);
  const safeTop = clampFinite(params.safeTopPx ?? 8, 0, 160, 8);
  const safeBottom = clampFinite(params.safeBottomPx ?? 8, 0, 160, 8);
  const cardHeight = clampFinite(params.estimatedCardHeightPx ?? 168, 120, Math.max(140, vh - 40), 168);

  const cardWidth = Math.min(360, Math.max(248, vw - 24));
  const minLeft = 12;
  const maxLeft = Math.max(minLeft, vw - cardWidth - 12);
  const minTop = safeTop + 12;
  const maxTop = Math.max(minTop, vh - safeBottom - cardHeight - 12);

  const rect = params.targetRect;
  const validRect =
    rect !== null &&
    rect !== undefined &&
    Number.isFinite(rect.top) &&
    Number.isFinite(rect.left) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 1 &&
    rect.height > 1;

  if (!validRect || !rect) {
    return {
      hasTargetHole: false,
      hole: null,
      cardLeft: Math.round((vw - cardWidth) * 0.5),
      cardTop: Math.round(clampFinite(vh * 0.42, minTop, maxTop, minTop)),
      cardWidth,
      arrowDirection: 'none',
      arrowCenterOffsetPx: Math.round(cardWidth * 0.5),
    };
  }

  const rawRight =
    typeof rect.right === 'number' && Number.isFinite(rect.right) ? rect.right : rect.left + rect.width;
  const rawBottom =
    typeof rect.bottom === 'number' && Number.isFinite(rect.bottom) ? rect.bottom : rect.top + rect.height;

  const holeLeft = clampFinite(rect.left - pad, 0, vw, 0);
  const holeTop = clampFinite(rect.top - pad, 0, vh, 0);
  const holeRight = clampFinite(rawRight + pad, holeLeft, vw, holeLeft);
  const holeBottom = clampFinite(rawBottom + pad, holeTop, vh, holeTop);
  const holeWidth = Math.max(0, holeRight - holeLeft);
  const holeHeight = Math.max(0, holeBottom - holeTop);

  if (holeWidth < 4 || holeHeight < 4) {
    return {
      hasTargetHole: false,
      hole: null,
      cardLeft: Math.round((vw - cardWidth) * 0.5),
      cardTop: Math.round(clampFinite(vh * 0.42, minTop, maxTop, minTop)),
      cardWidth,
      arrowDirection: 'none',
      arrowCenterOffsetPx: Math.round(cardWidth * 0.5),
    };
  }

  const holeCenterX = holeLeft + holeWidth * 0.5;
  const cardLeft = Math.round(clampFinite(holeCenterX - cardWidth * 0.5, minLeft, maxLeft, minLeft));
  const arrowCenterOffsetPx = Math.round(
    clampFinite(holeCenterX - cardLeft, 24, Math.max(24, cardWidth - 24), cardWidth * 0.5),
  );

  const spaceAbove = holeTop - minTop;
  const spaceBelow = vh - safeBottom - holeBottom - 12;
  const placeAbove = spaceAbove >= cardHeight + 14 || spaceAbove >= spaceBelow;

  const rawTop = placeAbove ? holeTop - cardHeight - 14 : holeBottom + 14;
  const cardTop = Math.round(clampFinite(rawTop, minTop, maxTop, minTop));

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
    cardLeft,
    cardTop,
    cardWidth,
    arrowDirection: placeAbove ? 'down' : 'up',
    arrowCenterOffsetPx,
  };
}

export function loadPanelTourState(saveId: string): PanelTourPersistedState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const cleanId = sanitizeSaveId(saveId);
    const raw = window.localStorage.getItem(getPanelTourStorageKey(cleanId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PanelTourPersistedState> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.saveId === 'string' && parsed.saveId.trim() !== cleanId) {
      return null;
    }
    return {
      schemaVersion: PANEL_TOUR_SCHEMA_VERSION,
      saveId: cleanId,
      completed: Boolean(parsed.completed),
      updatedAtIso:
        typeof parsed.updatedAtIso === 'string' && parsed.updatedAtIso.trim().length > 0
          ? parsed.updatedAtIso.trim()
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function hasCompletedPanelTour(saveId: string): boolean {
  return Boolean(loadPanelTourState(saveId)?.completed);
}

export function savePanelTourCompleted(saveId: string, completed = true, nowIso?: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const cleanId = sanitizeSaveId(saveId);
    const payload: PanelTourPersistedState = {
      schemaVersion: PANEL_TOUR_SCHEMA_VERSION,
      saveId: cleanId,
      completed: Boolean(completed),
      updatedAtIso:
        typeof nowIso === 'string' && nowIso.trim().length > 0
          ? nowIso.trim()
          : new Date().toISOString(),
    };
    window.localStorage.setItem(getPanelTourStorageKey(cleanId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota or restricted-privacy errors
  }
}

export function clearPanelTourState(saveId: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.removeItem(getPanelTourStorageKey(saveId));
  } catch {
    // Ignore storage errors
  }
}
