/**
 * Pure, deterministic, SSR/test-safe Responsive HUD & Anti-Overlap Layout Engine
 * for Takvin's 3D City & Planet Viewport (Mobile-first + Tablet + Desktop).
 *
 * Responsibilities:
 * - Resolves breakpoint tiers (`mobile` < 768px, `tablet` 768–1199px, `desktop` >= 1200px).
 * - Computes default collapsible states for side widgets («نقشه جهان»,
 *   «بیداری نخستین قانون دائو / مسیر پیشرفت تمدن», «جهش تکاملی سیاره», «مشاور کیهانی»):
 *   collapsed by default on mobile (< 768px), expanded by default on tablet/desktop.
 * - Guarantees zero vertical overlap between top glass bar, minimap, quest compass,
 *   deadlock alerts, bottom dock, level guidance banner, Planet3D bottom village
 *   controls («زمین ساخته‌شده / میدان / سرباز»), and the floating next-step pill.
 * - Computes safe-area inset budgets and bottom dock responsive sizing so horizontal
 *   clipping never occurs on narrow mobile viewports (320px–430px).
 * - Calculates unobstructed central 3D viewport ratio (guaranteed >= 65% on mobile
 *   when side widgets are collapsed).
 *
 * Zero side effects on import: zero `window`/`document`/`WebGL` dependencies.
 */

export type CityHudBreakpointTier = 'mobile' | 'tablet' | 'desktop';

export type CitySideWidgetId =
  | 'world_map'
  | 'quest_compass'
  | 'level_guidance'
  | 'advisor';

export type CitySideWidgetCollapsedState = Readonly<Record<CitySideWidgetId, boolean>>;

export interface CityHudSafeAreaInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface CityHudResponsiveInput {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly safeArea?: Partial<CityHudSafeAreaInsets>;
  readonly topBarHeightPx?: number;
  readonly bottomDockHeightPx?: number;
  readonly isBottomDockVisible?: boolean;
  readonly isBottomDockCollapsed?: boolean;
  readonly hasActiveInspector?: boolean;
  readonly hasLevelGuidance?: boolean;
  readonly isLevelGuidanceCollapsed?: boolean;
  readonly isLevelGuidanceRoadmapExpanded?: boolean;
  readonly isWorldMapVisible?: boolean;
  readonly isWorldMapCollapsed?: boolean;
  readonly isQuestCompassVisible?: boolean;
  readonly isQuestCompassCollapsed?: boolean;
  readonly isAdvisorVisible?: boolean;
  readonly isAdvisorCollapsed?: boolean;
  readonly measuredAdvisorHeightPx?: number;
  readonly measuredQuestHeightPx?: number;
  readonly measuredLevelGuidanceHeightPx?: number;
  readonly hasActiveTopCrisisBanner?: boolean;
  readonly hasActiveTopInfoToast?: boolean;
  readonly measuredTopCrisisBannerHeightPx?: number;
  readonly useConsolidatedMobileBottomBar?: boolean;
  readonly isZenMode?: boolean;
}

export interface CityHudResponsiveLayout {
  readonly tier: CityHudBreakpointTier;
  readonly isMobile: boolean;
  readonly isZenMode: boolean;
  readonly topBarMaxRows: 1 | 2;
  readonly maxTopPrimaryResources: number;
  readonly useSecondaryPopoverMenu: boolean;
  readonly defaultWidgetsCollapsed: boolean;
  readonly safeAreaInsets: CityHudSafeAreaInsets;
  readonly topSafeOffsetPx: number;
  readonly topCrisisBannerTopPx: number;
  readonly topInfoToastTopPx: number;
  readonly toastBannerZIndex: number;
  readonly infoToastZIndex: number;
  readonly topLeftStackTopPx: number;
  readonly topRightStackTopPx: number;
  readonly planetControlsTopPx: number;
  readonly planetCenterBannerTopPx: number;
  readonly questCompassTopPx: number;
  readonly deadlockAlertTopPx: number;
  readonly bottomDockOccupiedHeightPx: number;
  readonly levelGuidanceBottomPx: number;
  readonly consolidatedBottomStripBottomPx: number;
  readonly planetBottomControlsBottomPx: number;
  readonly nextStepPillBottomPx: number;
  readonly sideCardMaxWidthPx: number;
  readonly sideChipMaxWidthPx: number;
  readonly bottomDockCompactMode: boolean;
  readonly bottomDockItemMinWidthPx: number;
  readonly estimatedCenterFreeRatio: number;
}

export interface BottomDockFitSpec {
  readonly isCompactMobile: boolean;
  readonly showCategoryHeaders: boolean;
  readonly itemMinWidthPx: number;
  readonly itemMinHeightPx: number;
  readonly horizontalPaddingPx: number;
  readonly gapPx: number;
  readonly edgeFadeWidthPx: number;
  readonly needsHorizontalScroll: boolean;
  readonly maxContainerWidthPx: number;
}

export interface HorizontalScrollOverflowEdges {
  readonly hasLeftOverflow: boolean;
  readonly hasRightOverflow: boolean;
}

export const CITY_HUD_MOBILE_MAX_WIDTH_PX = 768;
export const CITY_HUD_DESKTOP_MIN_WIDTH_PX = 1200;
export const CITY_HUD_MIN_FREE_CENTER_RATIO = 0.65;

export const CITY_SIDE_WIDGETS_MAX_Z_INDEX = 34;
export const CITY_HUD_SHELL_Z_INDEX = 40;
export const CITY_INFO_TOAST_Z_INDEX = 47;
export const CITY_TOAST_BANNER_Z_INDEX = 48;

export const DEFAULT_CITY_VIEWPORT_WIDTH_PX = 390;
export const DEFAULT_CITY_VIEWPORT_HEIGHT_PX = 844;

const MIN_VIEWPORT_DIM_PX = 240;
const MAX_VIEWPORT_DIM_PX = 8192;
const MAX_SAFE_AREA_INSET_PX = 120;

const VERTICAL_STACK_GAP_PX = 10;
const COMPACT_CHIP_HEIGHT_PX = 44;
const EXPANDED_MINIMAP_HEIGHT_PX = 152;
const DEFAULT_TOP_BAR_HEIGHT_MOBILE_PX = 58;
const DEFAULT_TOP_BAR_HEIGHT_TABLET_PX = 56;
const DEFAULT_TOP_BAR_HEIGHT_DESKTOP_PX = 54;
const DEFAULT_TOP_CRISIS_BANNER_MOBILE_PX = 48;
const DEFAULT_TOP_CRISIS_BANNER_DESKTOP_PX = 54;
const DEFAULT_BOTTOM_DOCK_HEIGHT_MOBILE_PX = 56;
const DEFAULT_BOTTOM_DOCK_HEIGHT_DESKTOP_PX = 78;
const COLLAPSED_BOTTOM_DOCK_HEIGHT_PX = 48;
const PLANET_BOTTOM_CONTROLS_HEIGHT_PX = 40;
const DEFAULT_LEVEL_GUIDANCE_EXPANDED_MOBILE_PX = 94;
const DEFAULT_LEVEL_GUIDANCE_EXPANDED_DESKTOP_PX = 104;
const LEVEL_GUIDANCE_ROADMAP_EXTRA_PX = 160;
const DEFAULT_ADVISOR_EXPANDED_HEIGHT_PX = 136;
const DEFAULT_QUEST_EXPANDED_HEIGHT_PX = 68;

function sanitizePositiveFinite(
  value: unknown,
  fallback: number,
  minValue: number,
  maxValue: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(maxValue, Math.max(minValue, value));
}

function sanitizeNonNegativeFinite(
  value: unknown,
  fallback: number,
  maxValue: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.min(maxValue, Math.max(0, value));
}

export function sanitizeSafeAreaInsets(
  raw?: Partial<CityHudSafeAreaInsets> | null,
): CityHudSafeAreaInsets {
  if (!raw || typeof raw !== 'object') {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  return {
    top: Math.round(sanitizeNonNegativeFinite(raw.top, 0, MAX_SAFE_AREA_INSET_PX)),
    right: Math.round(sanitizeNonNegativeFinite(raw.right, 0, MAX_SAFE_AREA_INSET_PX)),
    bottom: Math.round(sanitizeNonNegativeFinite(raw.bottom, 0, MAX_SAFE_AREA_INSET_PX)),
    left: Math.round(sanitizeNonNegativeFinite(raw.left, 0, MAX_SAFE_AREA_INSET_PX)),
  };
}

/**
 * Classifies viewport width into mobile (< 768px), tablet (768–1199px), or desktop (>= 1200px).
 */
export function resolveCityHudBreakpointTier(viewportWidth: number): CityHudBreakpointTier {
  const safeWidth = sanitizePositiveFinite(
    viewportWidth,
    DEFAULT_CITY_VIEWPORT_WIDTH_PX,
    MIN_VIEWPORT_DIM_PX,
    MAX_VIEWPORT_DIM_PX,
  );
  if (safeWidth < CITY_HUD_MOBILE_MAX_WIDTH_PX) {
    return 'mobile';
  }
  if (safeWidth < CITY_HUD_DESKTOP_MIN_WIDTH_PX) {
    return 'tablet';
  }
  return 'desktop';
}

/**
 * Creates the initial collapsed state map for all side widgets:
 * - On mobile (< 768px): all widgets default to collapsed (`true`) to preserve >= 65% free center space.
 * - On tablet/desktop (>= 768px): all widgets default to expanded (`false`).
 */
export function createDefaultCitySideWidgetState(
  viewportWidth: number,
): CitySideWidgetCollapsedState {
  const isMobile = resolveCityHudBreakpointTier(viewportWidth) === 'mobile';
  return {
    world_map: isMobile,
    quest_compass: isMobile,
    level_guidance: isMobile,
    advisor: isMobile,
  };
}

/**
 * Pure toggle helper for a single collapsible HUD widget.
 * When `exclusiveOnMobile` is true and a widget is being expanded, rival side widgets
 * collapse automatically so mobile screens never accumulate stacked cards over the 3D scene.
 */
export function toggleCitySideWidget(
  current: CitySideWidgetCollapsedState,
  widgetId: CitySideWidgetId,
  exclusiveOnMobile = false,
): CitySideWidgetCollapsedState {
  const safeCurrent: CitySideWidgetCollapsedState = {
    world_map: Boolean(current?.world_map),
    quest_compass: Boolean(current?.quest_compass),
    level_guidance: Boolean(current?.level_guidance),
    advisor: Boolean(current?.advisor),
  };

  const nextCollapsed = !safeCurrent[widgetId];
  if (exclusiveOnMobile && !nextCollapsed) {
    return {
      world_map: widgetId === 'world_map' ? false : true,
      quest_compass: widgetId === 'quest_compass' ? false : true,
      level_guidance: widgetId === 'level_guidance' ? false : true,
      advisor: widgetId === 'advisor' ? false : true,
    };
  }

  return {
    ...safeCurrent,
    [widgetId]: nextCollapsed,
  };
}

/**
 * Pure helper to set a specific collapsed value for one widget without mutating input.
 */
export function setCitySideWidgetCollapsed(
  current: CitySideWidgetCollapsedState,
  widgetId: CitySideWidgetId,
  collapsed: boolean,
  exclusiveOnMobile = false,
): CitySideWidgetCollapsedState {
  const safeCurrent: CitySideWidgetCollapsedState = {
    world_map: Boolean(current?.world_map),
    quest_compass: Boolean(current?.quest_compass),
    level_guidance: Boolean(current?.level_guidance),
    advisor: Boolean(current?.advisor),
  };
  const nextCollapsed = Boolean(collapsed);

  if (exclusiveOnMobile && !nextCollapsed) {
    return {
      world_map: widgetId === 'world_map' ? false : true,
      quest_compass: widgetId === 'quest_compass' ? false : true,
      level_guidance: widgetId === 'level_guidance' ? false : true,
      advisor: widgetId === 'advisor' ? false : true,
    };
  }

  if (safeCurrent[widgetId] === nextCollapsed) {
    return safeCurrent;
  }

  return {
    ...safeCurrent,
    [widgetId]: nextCollapsed,
  };
}

/**
 * Computes responsive sizing and scroll budget for the bottom navigation dock
 * so buttons never clip horizontally on narrow mobile screens (320px–430px)
 * while preserving >= 44px touch targets.
 */
export function resolveBottomDockFitSpec(
  viewportWidth: number,
  itemCount: number,
  safeAreaHorizontalPx = 0,
): BottomDockFitSpec {
  const safeWidth = sanitizePositiveFinite(
    viewportWidth,
    DEFAULT_CITY_VIEWPORT_WIDTH_PX,
    MIN_VIEWPORT_DIM_PX,
    MAX_VIEWPORT_DIM_PX,
  );
  const safeItems = Math.max(
    1,
    Math.min(20, Math.round(sanitizeNonNegativeFinite(itemCount, 6, 20) || 6)),
  );
  const safeHoriz = sanitizeNonNegativeFinite(safeAreaHorizontalPx, 0, MAX_SAFE_AREA_INSET_PX * 2);

  const tier = resolveCityHudBreakpointTier(safeWidth);
  const isCompactMobile = tier === 'mobile';
  const sideMargin = isCompactMobile ? 16 : 24;
  const maxContainerWidthPx = Math.max(220, Math.floor(safeWidth - safeHoriz - sideMargin));

  const itemMinWidthPx = isCompactMobile ? (safeWidth <= 375 ? 46 : 50) : 56;
  const itemMinHeightPx = isCompactMobile ? 44 : 48;
  const horizontalPaddingPx = isCompactMobile ? 8 : 10;
  const gapPx = isCompactMobile ? 4 : 8;

  const estimatedTotalWidth =
    horizontalPaddingPx * 2 + safeItems * itemMinWidthPx + Math.max(0, safeItems - 1) * gapPx;
  const needsHorizontalScroll = estimatedTotalWidth > maxContainerWidthPx;

  return {
    isCompactMobile,
    showCategoryHeaders: !isCompactMobile,
    itemMinWidthPx,
    itemMinHeightPx,
    horizontalPaddingPx,
    gapPx,
    edgeFadeWidthPx: needsHorizontalScroll ? (isCompactMobile ? 24 : 18) : 0,
    needsHorizontalScroll,
    maxContainerWidthPx,
  };
}

/**
 * Pure, RTL/LTR-safe detector for horizontal scroll container overflow edges.
 * Used to render subtle scroll edge fade masks so icons/text on the trailing edge
 * never look abruptly chopped mid-glyph on narrow mobile screens (360px–430px).
 */
export function computeHorizontalScrollOverflowEdges(
  scrollLeft: number,
  scrollWidth: number,
  clientWidth: number,
  isRtl = true,
  thresholdPx = 2,
): HorizontalScrollOverflowEdges {
  const safeScrollWidth = sanitizeNonNegativeFinite(scrollWidth, 0, 32768);
  const safeClientWidth = sanitizeNonNegativeFinite(clientWidth, 0, 32768);
  const safeThreshold = sanitizeNonNegativeFinite(thresholdPx, 2, 40);
  const maxScroll = Math.max(0, safeScrollWidth - safeClientWidth);

  if (maxScroll <= safeThreshold) {
    return { hasLeftOverflow: false, hasRightOverflow: false };
  }

  const safeScrollLeft = Number.isFinite(scrollLeft) ? scrollLeft : 0;

  if (isRtl) {
    const distanceFromRightStart = Math.min(maxScroll, Math.abs(safeScrollLeft));
    return {
      hasRightOverflow: distanceFromRightStart > safeThreshold,
      hasLeftOverflow: maxScroll - distanceFromRightStart > safeThreshold,
    };
  }

  const distanceFromLeftStart = Math.min(maxScroll, Math.max(0, safeScrollLeft));
  return {
    hasLeftOverflow: distanceFromLeftStart > safeThreshold,
    hasRightOverflow: maxScroll - distanceFromLeftStart > safeThreshold,
  };
}

/**
 * Computes the complete, non-overlapping responsive HUD layout for mobile, tablet, and desktop.
 */
export function computeCityHudResponsiveLayout(
  input: CityHudResponsiveInput,
): CityHudResponsiveLayout {
  const safeInput: Partial<CityHudResponsiveInput> =
    input && typeof input === 'object' ? input : {};

  const width = sanitizePositiveFinite(
    safeInput.viewportWidth,
    DEFAULT_CITY_VIEWPORT_WIDTH_PX,
    MIN_VIEWPORT_DIM_PX,
    MAX_VIEWPORT_DIM_PX,
  );
  const height = sanitizePositiveFinite(
    safeInput.viewportHeight,
    DEFAULT_CITY_VIEWPORT_HEIGHT_PX,
    MIN_VIEWPORT_DIM_PX,
    MAX_VIEWPORT_DIM_PX,
  );

  const tier = resolveCityHudBreakpointTier(width);
  const isMobile = tier === 'mobile';
  const safeAreaInsets = sanitizeSafeAreaInsets(safeInput.safeArea);

  const defaultTopHeight = isMobile
    ? DEFAULT_TOP_BAR_HEIGHT_MOBILE_PX
    : tier === 'tablet'
      ? DEFAULT_TOP_BAR_HEIGHT_TABLET_PX
      : DEFAULT_TOP_BAR_HEIGHT_DESKTOP_PX;

  const topBarHeightPx = Math.ceil(
    sanitizePositiveFinite(safeInput.topBarHeightPx, defaultTopHeight, 44, 220),
  );

  const topSafeOffsetPx = Math.ceil(
    safeAreaInsets.top + topBarHeightPx + VERTICAL_STACK_GAP_PX,
  );

  const isZenMode = Boolean(safeInput.isZenMode);
  const hasActiveTopCrisisBanner = Boolean(safeInput.hasActiveTopCrisisBanner) && !isZenMode;
  const hasActiveTopInfoToast = Boolean(safeInput.hasActiveTopInfoToast) && !isZenMode;
  const topCrisisBannerTopPx = topSafeOffsetPx;
  const defaultTopCrisisHeight = isMobile
    ? DEFAULT_TOP_CRISIS_BANNER_MOBILE_PX
    : DEFAULT_TOP_CRISIS_BANNER_DESKTOP_PX;
  const topCrisisOccupiedHeightPx = hasActiveTopCrisisBanner
    ? Math.ceil(
        sanitizePositiveFinite(
          safeInput.measuredTopCrisisBannerHeightPx,
          defaultTopCrisisHeight,
          36,
          120,
        ),
      )
    : 0;

  // Flush against the lower edge of the top frosted-glass bar when no crisis banner is active,
  // or tucked right below an active crisis banner — always painted above side chips (z-47/z-48).
  const topBarBottomEdgeAnchorPx = Math.max(8, Math.ceil(safeAreaInsets.top + topBarHeightPx + 2));
  const topInfoToastTopPx = hasActiveTopCrisisBanner
    ? topCrisisBannerTopPx + topCrisisOccupiedHeightPx + 6
    : topBarBottomEdgeAnchorPx;

  // When a crisis banner is visible, shift all side widgets strictly beneath it with safe gap.
  // When only a transient info toast is active on mobile, also guarantee clearance below the top edge.
  const belowTopBannerBasePx = hasActiveTopCrisisBanner
    ? topCrisisBannerTopPx + topCrisisOccupiedHeightPx + 10
    : hasActiveTopInfoToast && isMobile
      ? Math.max(topSafeOffsetPx, topInfoToastTopPx + 42)
      : topSafeOffsetPx;

  // Resolve widget visibility & collapsed states
  const isWorldMapVisible = safeInput.isWorldMapVisible ?? true;
  const isWorldMapCollapsed = safeInput.isWorldMapCollapsed ?? isMobile;

  const isQuestCompassVisible = safeInput.isQuestCompassVisible ?? true;
  const isQuestCompassCollapsed = safeInput.isQuestCompassCollapsed ?? isMobile;

  const isAdvisorVisible = safeInput.isAdvisorVisible ?? false;
  const isAdvisorCollapsed = safeInput.isAdvisorCollapsed ?? isMobile;

  const isBottomDockVisible = safeInput.isBottomDockVisible ?? true;
  const isBottomDockCollapsed = safeInput.isBottomDockCollapsed ?? false;
  const hasActiveInspector = safeInput.hasActiveInspector ?? false;

  const hasLevelGuidance = (safeInput.hasLevelGuidance ?? true) && !hasActiveInspector;
  const isLevelGuidanceCollapsed = safeInput.isLevelGuidanceCollapsed ?? isMobile;
  const isLevelGuidanceRoadmapExpanded = Boolean(safeInput.isLevelGuidanceRoadmapExpanded);
  const useConsolidatedMobileBottomBar =
    isMobile && Boolean(safeInput.useConsolidatedMobileBottomBar) && !hasActiveInspector;

  // Top-right stack (Advisor in RTL `start`, Planet3D right controls beneath it)
  const topRightStackTopPx = belowTopBannerBasePx;
  const advisorOccupiedHeightPx = isAdvisorVisible
    ? isAdvisorCollapsed
      ? COMPACT_CHIP_HEIGHT_PX
      : Math.ceil(
          sanitizePositiveFinite(
            safeInput.measuredAdvisorHeightPx,
            DEFAULT_ADVISOR_EXPANDED_HEIGHT_PX,
            COMPACT_CHIP_HEIGHT_PX,
            260,
          ),
        )
    : 0;

  const planetControlsTopPx = isAdvisorVisible
    ? topRightStackTopPx + advisorOccupiedHeightPx + VERTICAL_STACK_GAP_PX
    : topRightStackTopPx;

  // Top-left stack (WorldMinimap in `left-2`, QuestCompass below it, DeadlockAlert below QuestCompass)
  // On mobile, because both Advisor (right/start) and WorldMinimap (left/end) default to compact
  // side-by-side 44px chips, they sit cleanly on the SAME top row without pushing down the center!
  const topLeftStackTopPx =
    isMobile && isAdvisorVisible && !isAdvisorCollapsed
      ? topRightStackTopPx + advisorOccupiedHeightPx + VERTICAL_STACK_GAP_PX
      : belowTopBannerBasePx;

  const worldMapOccupiedHeightPx = isWorldMapVisible
    ? isWorldMapCollapsed
      ? COMPACT_CHIP_HEIGHT_PX
      : EXPANDED_MINIMAP_HEIGHT_PX
    : 0;

  const questCompassTopPx =
    topLeftStackTopPx +
    (isWorldMapVisible ? worldMapOccupiedHeightPx + VERTICAL_STACK_GAP_PX : 0);

  const questOccupiedHeightPx = isQuestCompassVisible
    ? isQuestCompassCollapsed
      ? COMPACT_CHIP_HEIGHT_PX
      : Math.ceil(
          sanitizePositiveFinite(
            safeInput.measuredQuestHeightPx,
            DEFAULT_QUEST_EXPANDED_HEIGHT_PX,
            COMPACT_CHIP_HEIGHT_PX,
            340,
          ),
        )
    : 0;

  const deadlockAlertTopPx =
    questCompassTopPx +
    (isQuestCompassVisible ? questOccupiedHeightPx + VERTICAL_STACK_GAP_PX : 0);

  // Bottom stack: Bottom Dock -> LevelGuidanceBanner -> Planet3D bottom controls («زمین/میدان») -> NextStepPill («قدم بعدی»)
  const defaultDockHeight = isBottomDockCollapsed
    ? COLLAPSED_BOTTOM_DOCK_HEIGHT_PX
    : isMobile
      ? DEFAULT_BOTTOM_DOCK_HEIGHT_MOBILE_PX
      : DEFAULT_BOTTOM_DOCK_HEIGHT_DESKTOP_PX;

  const bottomDockOccupiedHeightPx =
    !isBottomDockVisible || hasActiveInspector
      ? 0
      : Math.ceil(
          sanitizePositiveFinite(safeInput.bottomDockHeightPx, defaultDockHeight, 44, 140),
        );

  const bottomEdgePaddingPx = safeAreaInsets.bottom + (isMobile ? 8 : 12);

  const levelGuidanceBottomPx =
    bottomEdgePaddingPx +
    (bottomDockOccupiedHeightPx > 0 ? bottomDockOccupiedHeightPx + 8 : 0);

  const consolidatedBottomStripBottomPx = levelGuidanceBottomPx;

  const defaultGuidanceHeight = isLevelGuidanceCollapsed
    ? COMPACT_CHIP_HEIGHT_PX
    : (isMobile
        ? DEFAULT_LEVEL_GUIDANCE_EXPANDED_MOBILE_PX
        : DEFAULT_LEVEL_GUIDANCE_EXPANDED_DESKTOP_PX) +
      (isLevelGuidanceRoadmapExpanded ? LEVEL_GUIDANCE_ROADMAP_EXTRA_PX : 0);

  const levelGuidanceOccupiedHeightPx = hasLevelGuidance
    ? isLevelGuidanceCollapsed
      ? COMPACT_CHIP_HEIGHT_PX
      : Math.ceil(
          sanitizePositiveFinite(
            safeInput.measuredLevelGuidanceHeightPx,
            defaultGuidanceHeight,
            COMPACT_CHIP_HEIGHT_PX,
            360,
          ),
        )
    : 0;

  // Planet3D's bottom village strip (`زمین ساخته‌شده` / `میدان` / `آموزش سرباز`) MUST sit strictly above
  // both Bottom Dock AND LevelGuidanceBanner so they NEVER overlap!
  // When mobile consolidated bottom strip is active, all 3 secondary rows merge into 1 slim row.
  const planetBottomControlsBottomPx = useConsolidatedMobileBottomBar
    ? consolidatedBottomStripBottomPx
    : levelGuidanceBottomPx +
      (levelGuidanceOccupiedHeightPx > 0 ? levelGuidanceOccupiedHeightPx + 8 : 0);

  // Floating Next-Step pill (`قدم بعدی`) sits cleanly above Planet3D bottom strip
  const nextStepPillBottomPx = useConsolidatedMobileBottomBar
    ? consolidatedBottomStripBottomPx
    : planetBottomControlsBottomPx + PLANET_BOTTOM_CONTROLS_HEIGHT_PX + 8;

  // Responsive card & side-chip width bounds (keeps mobile chips strictly in edge lanes away from center)
  const horizontalInsetTotal = safeAreaInsets.left + safeAreaInsets.right;
  const sideCardMaxWidthPx = isMobile
    ? Math.max(210, Math.min(340, Math.floor(width - horizontalInsetTotal - 20)))
    : tier === 'tablet'
      ? 336
      : 364;
  const sideChipMaxWidthPx = isMobile
    ? Math.max(132, Math.min(176, Math.floor((width - horizontalInsetTotal - 28) * 0.46)))
    : 220;

  // Estimate unobstructed central 3D viewport area ratio (0..1)
  // Measure opaque/frosted HUD surfaces (excluding transparent safe-area padding margins
  // where the 3D scene remains visible). Collapsed corner chips only occupy compact pill areas.
  const totalArea = Math.max(1, width * height);
  const topBandArea = isZenMode ? 0 : width * Math.min(height, topBarHeightPx);
  const topCrisisArea =
    !isZenMode && hasActiveTopCrisisBanner
      ? Math.min(width - 20, 420) * topCrisisOccupiedHeightPx
      : 0;
  const bottomBandArea = isZenMode ? 0 : width * Math.min(height, bottomDockOccupiedHeightPx);

  const worldMapArea =
    !isZenMode && isWorldMapVisible
      ? (isWorldMapCollapsed ? 104 : 114) * worldMapOccupiedHeightPx
      : 0;
  const questArea =
    !isZenMode && isQuestCompassVisible
      ? (isQuestCompassCollapsed ? 116 : Math.min(width - 20, sideCardMaxWidthPx)) *
        questOccupiedHeightPx
      : 0;
  const advisorArea =
    !isZenMode && isAdvisorVisible
      ? (isAdvisorCollapsed ? 96 : Math.min(width - 20, sideCardMaxWidthPx)) *
        advisorOccupiedHeightPx
      : 0;
  const guidanceArea =
    !isZenMode && hasLevelGuidance
      ? (isLevelGuidanceCollapsed ? Math.min(width - 24, 180) : Math.min(width - 20, 420)) *
        levelGuidanceOccupiedHeightPx
      : 0;

  const zenReturnButtonArea = isZenMode ? 96 * 44 : 0;

  const occupiedArea = Math.min(
    totalArea,
    topBandArea +
      topCrisisArea +
      bottomBandArea +
      worldMapArea +
      questArea +
      advisorArea +
      guidanceArea +
      zenReturnButtonArea,
  );
  const estimatedCenterFreeRatio = Number(
    Math.max(0, Math.min(1, 1 - occupiedArea / totalArea)).toFixed(3),
  );

  const dockFit = resolveBottomDockFitSpec(width, 8, horizontalInsetTotal);

  return {
    tier,
    isMobile,
    isZenMode,
    topBarMaxRows: isMobile ? 2 : 1,
    maxTopPrimaryResources: isMobile ? 3 : tier === 'tablet' ? 4 : 5,
    useSecondaryPopoverMenu: isMobile || tier === 'tablet',
    defaultWidgetsCollapsed: isMobile,
    safeAreaInsets,
    topSafeOffsetPx,
    topCrisisBannerTopPx,
    topInfoToastTopPx,
    toastBannerZIndex: CITY_TOAST_BANNER_Z_INDEX,
    infoToastZIndex: CITY_INFO_TOAST_Z_INDEX,
    topLeftStackTopPx,
    topRightStackTopPx,
    planetControlsTopPx,
    planetCenterBannerTopPx: belowTopBannerBasePx,
    questCompassTopPx,
    deadlockAlertTopPx,
    bottomDockOccupiedHeightPx,
    levelGuidanceBottomPx,
    consolidatedBottomStripBottomPx,
    planetBottomControlsBottomPx,
    nextStepPillBottomPx,
    sideCardMaxWidthPx,
    sideChipMaxWidthPx,
    bottomDockCompactMode: dockFit.isCompactMobile,
    bottomDockItemMinWidthPx: dockFit.itemMinWidthPx,
    estimatedCenterFreeRatio,
  };
}
