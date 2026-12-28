/**
 * Pure, deterministic, SSR/test-safe viewport classification and touch/pointer
 * isolation guard engine for responsive mobile/tablet/desktop gameplay.
 *
 * Zero side effects on import: safe to evaluate in Node, Vitest, and SSR environments.
 */

export type ViewportTier = 'compact_mobile' | 'tablet' | 'desktop';

export type ViewportMetrics = {
  readonly width: number;
  readonly height: number;
  readonly tier: ViewportTier;
  readonly isLandscape: boolean;
  readonly isShortViewport: boolean;
};

export type PointerInteractionContext = {
  readonly isModalOpen: boolean;
  readonly isDrawerOpen: boolean;
  readonly isHudDragging: boolean;
};

export const DEFAULT_VIEWPORT_WIDTH = 390;
export const DEFAULT_VIEWPORT_HEIGHT = 844;
export const COMPACT_MOBILE_MAX_WIDTH = 768;
export const TABLET_MAX_WIDTH = 1180;
export const SHORT_VIEWPORT_MAX_HEIGHT = 560;
export const DEFAULT_VIEWPORT_DELTA_THRESHOLD_PX = 16;

function sanitizePositiveDimension(value: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

function sanitizeNonNegativeThreshold(value: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

/**
 * Classifies viewport dimensions into deterministic responsive tiers and flags.
 * Sanitizes non-finite or `<= 0` inputs to safe mobile defaults (`390x844`).
 */
export function resolveViewportMetrics(width: number, height: number): ViewportMetrics {
  const safeWidth = sanitizePositiveDimension(width, DEFAULT_VIEWPORT_WIDTH);
  const safeHeight = sanitizePositiveDimension(height, DEFAULT_VIEWPORT_HEIGHT);

  let tier: ViewportTier;
  if (safeWidth < COMPACT_MOBILE_MAX_WIDTH) {
    tier = 'compact_mobile';
  } else if (safeWidth < TABLET_MAX_WIDTH) {
    tier = 'tablet';
  } else {
    tier = 'desktop';
  }

  return {
    width: safeWidth,
    height: safeHeight,
    tier,
    isLandscape: safeWidth > safeHeight,
    isShortViewport: safeHeight < SHORT_VIEWPORT_MAX_HEIGHT,
  };
}

/**
 * Returns `true` whenever any modal, drawer, or active HUD drag/scroll is open
 * so touches and wheel gestures on UI overlays never bleed through to the 3D canvas.
 */
export function shouldBlockCanvasPointerInput(ctx: PointerInteractionContext): boolean {
  if (!ctx || typeof ctx !== 'object') {
    return false;
  }
  return Boolean(ctx.isModalOpen || ctx.isDrawerOpen || ctx.isHudDragging);
}

/**
 * Returns deterministic responsive HUD layout & spacing utility classes
 * for the given viewport metrics.
 */
export function resolveHudScaleClass(metrics: ViewportMetrics): string {
  const safeMetrics =
    metrics && typeof metrics === 'object'
      ? resolveViewportMetrics(metrics.width, metrics.height)
      : resolveViewportMetrics(DEFAULT_VIEWPORT_WIDTH, DEFAULT_VIEWPORT_HEIGHT);

  if (safeMetrics.tier === 'compact_mobile') {
    return safeMetrics.isShortViewport
      ? 'hud-scale-compact-short gap-1 text-[11px]'
      : 'hud-scale-compact gap-1.5 text-xs';
  }

  if (safeMetrics.tier === 'tablet') {
    return safeMetrics.isShortViewport
      ? 'hud-scale-tablet-short gap-1.5 text-xs'
      : 'hud-scale-tablet gap-2 text-xs';
  }

  return safeMetrics.isShortViewport
    ? 'hud-scale-desktop-short gap-1.5 text-xs'
    : 'hud-scale-desktop gap-2.5 text-sm';
}

/**
 * Determines whether a new viewport measurement warrants a React state update.
 * Suppresses redundant updates when tier/orientation/short-viewport flags are
 * unchanged and width/height deltas are strictly below `thresholdPx` (default 16px).
 */
export function shouldUpdateViewportMetrics(
  prev: ViewportMetrics,
  next: ViewportMetrics,
  thresholdPx: number = DEFAULT_VIEWPORT_DELTA_THRESHOLD_PX,
): boolean {
  if (
    prev.tier !== next.tier ||
    prev.isLandscape !== next.isLandscape ||
    prev.isShortViewport !== next.isShortViewport
  ) {
    return true;
  }

  const safeThreshold = sanitizeNonNegativeThreshold(
    thresholdPx,
    DEFAULT_VIEWPORT_DELTA_THRESHOLD_PX,
  );
  const widthDelta = Math.abs(prev.width - next.width);
  const heightDelta = Math.abs(prev.height - next.height);

  if (!Number.isFinite(widthDelta) || !Number.isFinite(heightDelta)) {
    return true;
  }

  return widthDelta >= safeThreshold || heightDelta >= safeThreshold;
}
