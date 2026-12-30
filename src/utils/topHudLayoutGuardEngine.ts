/**
 * Pure, deterministic, SSR/test-safe Top-HUD Layout Guard Engine.
 *
 * Hotfix & UX Roadmap — Phase 9: Computes safe vertical offsets and card width
 * bounds for floating right-side advisor/quest cards (e.g. «گشایش نخستین قانون»,
 * «رونق بازار و خزانه») and left-side alert/compass stacks so they always sit
 * cleanly below the top resource bar + secondary toolbar strip with a guaranteed
 * vertical gap (>= 12px) across desktop, laptop, and mobile viewports.
 *
 * Zero side effects on import: safe to evaluate in Node, Vitest, Bun, and SSR.
 */

export interface TopHudSafeOffsetsInput {
  readonly viewportWidth: number;
  readonly topBarHeightPx?: number;
  readonly secondaryToolbarRows?: number;
  readonly safeAreaTopPx?: number;
}

export interface TopHudSafeOffsetsResult {
  readonly topRightCardOffsetPx: number;
  readonly topLeftCardOffsetPx: number;
  readonly isCompactViewport: boolean;
  readonly maxRightCardWidthPx: number;
}

export const DEFAULT_TOP_HUD_VIEWPORT_WIDTH_PX = 390;
export const COMPACT_TOP_HUD_MAX_WIDTH_PX = 768;
export const LAPTOP_TOP_HUD_MAX_WIDTH_PX = 1280;
export const MIN_TOP_HUD_VERTICAL_GAP_PX = 12;
export const DEFAULT_TOP_HUD_VERTICAL_GAP_PX = 14;
export const SECONDARY_TOOLBAR_ROW_HEIGHT_PX = 38;
export const DEFAULT_TOP_BAR_HEIGHT_COMPACT_PX = 64;
export const DEFAULT_TOP_BAR_HEIGHT_LAPTOP_PX = 58;
export const DEFAULT_TOP_BAR_HEIGHT_DESKTOP_PX = 56;
export const MAX_RIGHT_CARD_WIDTH_DESKTOP_PX = 372;
export const MAX_RIGHT_CARD_WIDTH_LAPTOP_PX = 352;
export const COMPACT_RIGHT_CARD_MIN_WIDTH_PX = 220;
export const COMPACT_RIGHT_CARD_SIDE_MARGIN_PX = 20;

function sanitizeViewportWidth(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  return DEFAULT_TOP_HUD_VIEWPORT_WIDTH_PX;
}

function sanitizeSafeAreaTopPx(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  return 0;
}

function resolveDefaultTopBarHeightPx(viewportWidth: number): number {
  if (viewportWidth < COMPACT_TOP_HUD_MAX_WIDTH_PX) {
    return DEFAULT_TOP_BAR_HEIGHT_COMPACT_PX;
  }
  if (viewportWidth < LAPTOP_TOP_HUD_MAX_WIDTH_PX) {
    return DEFAULT_TOP_BAR_HEIGHT_LAPTOP_PX;
  }
  return DEFAULT_TOP_BAR_HEIGHT_DESKTOP_PX;
}

function resolveDefaultSecondaryRows(viewportWidth: number): number {
  if (viewportWidth < LAPTOP_TOP_HUD_MAX_WIDTH_PX) {
    return 2;
  }
  return 1;
}

function sanitizeTopBarHeightPx(value: unknown, viewportWidth: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  return resolveDefaultTopBarHeightPx(viewportWidth);
}

function sanitizeSecondaryToolbarRows(value: unknown, viewportWidth: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.ceil(value);
  }
  return resolveDefaultSecondaryRows(viewportWidth);
}

function resolveMaxRightCardWidthPx(viewportWidth: number, isCompactViewport: boolean): number {
  if (!isCompactViewport) {
    return viewportWidth < LAPTOP_TOP_HUD_MAX_WIDTH_PX
      ? MAX_RIGHT_CARD_WIDTH_LAPTOP_PX
      : MAX_RIGHT_CARD_WIDTH_DESKTOP_PX;
  }

  const available = Math.floor(viewportWidth - COMPACT_RIGHT_CARD_SIDE_MARGIN_PX);
  if (available <= 0) {
    return Math.max(160, Math.floor(viewportWidth * 0.9));
  }
  return Math.min(
    MAX_RIGHT_CARD_WIDTH_DESKTOP_PX,
    Math.max(Math.min(COMPACT_RIGHT_CARD_MIN_WIDTH_PX, available), available),
  );
}

/**
 * Computes deterministic, non-overlapping top-right and top-left safe vertical
 * pixel offsets so floating advisor/quest cards and alert stacks sit cleanly
 * below the top resource bar and secondary action toolbar with at least 12px gap.
 */
export function computeTopHudSafeOffsets(
  input: TopHudSafeOffsetsInput,
): TopHudSafeOffsetsResult {
  const safeInput: Partial<TopHudSafeOffsetsInput> =
    input && typeof input === 'object' ? input : {};

  const safeViewportWidth = sanitizeViewportWidth(safeInput.viewportWidth);
  const isCompactViewport = safeViewportWidth < COMPACT_TOP_HUD_MAX_WIDTH_PX;
  const safeAreaTopPx = sanitizeSafeAreaTopPx(safeInput.safeAreaTopPx);
  const safeTopBarHeightPx = sanitizeTopBarHeightPx(safeInput.topBarHeightPx, safeViewportWidth);
  const safeSecondaryRows = sanitizeSecondaryToolbarRows(
    safeInput.secondaryToolbarRows,
    safeViewportWidth,
  );

  const secondaryStripHeightPx = safeSecondaryRows * SECONDARY_TOOLBAR_ROW_HEIGHT_PX;
  const verticalGapPx = Math.max(MIN_TOP_HUD_VERTICAL_GAP_PX, DEFAULT_TOP_HUD_VERTICAL_GAP_PX);

  const safeCardOffsetPx = Math.ceil(
    safeAreaTopPx + safeTopBarHeightPx + secondaryStripHeightPx + verticalGapPx,
  );

  return {
    topRightCardOffsetPx: safeCardOffsetPx,
    topLeftCardOffsetPx: safeCardOffsetPx,
    isCompactViewport,
    maxRightCardWidthPx: resolveMaxRightCardWidthPx(safeViewportWidth, isCompactViewport),
  };
}
