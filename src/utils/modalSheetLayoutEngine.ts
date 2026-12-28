/**
 * Pure, deterministic, SSR/test-safe modal & bottom-sheet layout helper
 * building on `ViewportMetrics` from `touchViewportGuardEngine.ts`.
 *
 * Zero side effects on import: safe to evaluate in Node, Vitest, and SSR environments.
 */

import {
  DEFAULT_VIEWPORT_HEIGHT,
  DEFAULT_VIEWPORT_WIDTH,
  resolveViewportMetrics,
  type ViewportMetrics,
  type ViewportTier,
} from './touchViewportGuardEngine';

export type ModalSizeVariant = 'sm' | 'md' | 'lg' | 'xl' | 'full';

export type ModalPresentation = 'bottom_sheet' | 'centered_dialog';

export type ModalLayoutSpec = {
  readonly presentation: ModalPresentation;
  readonly maxWidthClass: string;
  readonly maxHeightStyle: string;
  readonly bodyScrollClass: string;
  readonly stickyHeaderClass: string;
  readonly stickyFooterClass: string;
};

export const MIN_MODAL_Z_INDEX = 50;
export const MAX_MODAL_Z_INDEX = 90;

export const BOTTOM_SHEET_MAX_WIDTH_CLASS = 'w-full max-w-full rounded-t-2xl';
export const BOTTOM_SHEET_MAX_HEIGHT_STYLE =
  'calc(100dvh - env(safe-area-inset-top, 0px) - 16px)';
export const CENTERED_DIALOG_MAX_HEIGHT_STYLE = 'min(88dvh, 820px)';

export const MODAL_BODY_SCROLL_CLASS = 'flex-1 min-h-0 overflow-y-auto overscroll-contain';
export const MODAL_STICKY_HEADER_CLASS = 'sticky top-0 z-10 shrink-0';
export const MODAL_STICKY_FOOTER_CLASS = 'sticky bottom-0 z-10 shrink-0 safe-area-bottom';

const DESKTOP_SIZE_MAX_WIDTH_MAP: Readonly<Record<ModalSizeVariant, string>> = Object.freeze({
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
  full: 'max-w-6xl',
});

function isValidViewportTier(value: unknown): value is ViewportTier {
  return value === 'compact_mobile' || value === 'tablet' || value === 'desktop';
}

function sanitizeModalSizeVariant(size: ModalSizeVariant | undefined): ModalSizeVariant {
  if (size && Object.prototype.hasOwnProperty.call(DESKTOP_SIZE_MAX_WIDTH_MAP, size)) {
    return size;
  }
  return 'md';
}

function resolveSafeMetrics(metrics: ViewportMetrics | null | undefined): ViewportMetrics {
  if (!metrics || typeof metrics !== 'object') {
    return resolveViewportMetrics(DEFAULT_VIEWPORT_WIDTH, DEFAULT_VIEWPORT_HEIGHT);
  }

  const normalized = resolveViewportMetrics(metrics.width, metrics.height);
  const tier = isValidViewportTier(metrics.tier) ? metrics.tier : normalized.tier;
  const isShortViewport =
    typeof metrics.isShortViewport === 'boolean'
      ? metrics.isShortViewport
      : normalized.isShortViewport;
  const isLandscape =
    typeof metrics.isLandscape === 'boolean' ? metrics.isLandscape : normalized.isLandscape;

  return {
    width: normalized.width,
    height: normalized.height,
    tier,
    isLandscape,
    isShortViewport,
  };
}

/**
 * Resolves deterministic modal/sheet presentation and scroll layout tokens for
 * the current viewport tier and modal size variant.
 *
 * - On `compact_mobile` or `isShortViewport`, switches to a full-width `bottom_sheet`
 *   anchored cleanly inside `100dvh` with top safe-area clearance.
 * - On `tablet` / `desktop` with standard height, uses a `centered_dialog` sized by
 *   `ModalSizeVariant` (`sm` -> `max-w-md`, `md` -> `max-w-xl`, `lg` -> `max-w-3xl`,
 *   `xl` -> `max-w-5xl`, `full` -> `max-w-6xl`).
 * - Always provides `flex-1 min-h-0 overflow-y-auto overscroll-contain` plus sticky
 *   header/footer classes so close (`×`) and primary actions are never clipped.
 */
export function resolveModalLayoutSpec(
  metrics: ViewportMetrics,
  size: ModalSizeVariant = 'md',
): ModalLayoutSpec {
  const safeMetrics = resolveSafeMetrics(metrics);
  const safeSize = sanitizeModalSizeVariant(size);

  if (safeMetrics.tier === 'compact_mobile' || safeMetrics.isShortViewport) {
    return {
      presentation: 'bottom_sheet',
      maxWidthClass: BOTTOM_SHEET_MAX_WIDTH_CLASS,
      maxHeightStyle: BOTTOM_SHEET_MAX_HEIGHT_STYLE,
      bodyScrollClass: MODAL_BODY_SCROLL_CLASS,
      stickyHeaderClass: MODAL_STICKY_HEADER_CLASS,
      stickyFooterClass: MODAL_STICKY_FOOTER_CLASS,
    };
  }

  return {
    presentation: 'centered_dialog',
    maxWidthClass: DESKTOP_SIZE_MAX_WIDTH_MAP[safeSize],
    maxHeightStyle: CENTERED_DIALOG_MAX_HEIGHT_STYLE,
    bodyScrollClass: MODAL_BODY_SCROLL_CLASS,
    stickyHeaderClass: MODAL_STICKY_HEADER_CLASS,
    stickyFooterClass: MODAL_STICKY_FOOTER_CLASS,
  };
}

/**
 * Guards non-finite inputs and clamps modal z-index deterministically within
 * the safe layer window `[50, 90]` so modals never fall behind HUD bars or
 * conflict with critical top-level toasts.
 */
export function clampModalZIndex(layerOrder: number): number {
  if (typeof layerOrder !== 'number' || !Number.isFinite(layerOrder)) {
    return MIN_MODAL_Z_INDEX;
  }

  const rounded = Math.round(layerOrder);
  if (rounded < MIN_MODAL_Z_INDEX) {
    return MIN_MODAL_Z_INDEX;
  }
  if (rounded > MAX_MODAL_Z_INDEX) {
    return MAX_MODAL_Z_INDEX;
  }
  return rounded;
}
