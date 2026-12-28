import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TOP_BAR_HEIGHT_COMPACT_PX,
  DEFAULT_TOP_BAR_HEIGHT_DESKTOP_PX,
  DEFAULT_TOP_BAR_HEIGHT_LAPTOP_PX,
  DEFAULT_TOP_HUD_VIEWPORT_WIDTH_PX,
  MAX_RIGHT_CARD_WIDTH_DESKTOP_PX,
  MAX_RIGHT_CARD_WIDTH_LAPTOP_PX,
  MIN_TOP_HUD_VERTICAL_GAP_PX,
  SECONDARY_TOOLBAR_ROW_HEIGHT_PX,
  computeTopHudSafeOffsets,
} from '../topHudLayoutGuardEngine';

describe('topHudLayoutGuardEngine', () => {
  describe('computeTopHudSafeOffsets across desktop, laptop, and mobile viewports', () => {
    it('returns strictly non-overlapping topRightCardOffsetPx and topLeftCardOffsetPx for desktop (1280px+)', () => {
      const desktopCases = [
        { viewportWidth: 1280, topBarHeightPx: 56, secondaryToolbarRows: 1, safeAreaTopPx: 0 },
        { viewportWidth: 1440, topBarHeightPx: 60, secondaryToolbarRows: 1, safeAreaTopPx: 0 },
        { viewportWidth: 1920, topBarHeightPx: 64, secondaryToolbarRows: 2, safeAreaTopPx: 0 },
      ];

      for (const input of desktopCases) {
        const result = computeTopHudSafeOffsets(input);
        const expectedBarBottom =
          input.safeAreaTopPx +
          input.topBarHeightPx +
          input.secondaryToolbarRows * SECONDARY_TOOLBAR_ROW_HEIGHT_PX;

        expect(result.isCompactViewport).toBe(false);
        expect(result.maxRightCardWidthPx).toBe(MAX_RIGHT_CARD_WIDTH_DESKTOP_PX);
        expect(result.topRightCardOffsetPx).toBeGreaterThan(
          input.topBarHeightPx + input.secondaryToolbarRows,
        );
        expect(result.topRightCardOffsetPx - expectedBarBottom).toBeGreaterThanOrEqual(
          MIN_TOP_HUD_VERTICAL_GAP_PX,
        );
        expect(result.topLeftCardOffsetPx - expectedBarBottom).toBeGreaterThanOrEqual(
          MIN_TOP_HUD_VERTICAL_GAP_PX,
        );
      }
    });

    it('returns strictly non-overlapping offsets for laptop viewports (1024px–1366px)', () => {
      const laptopCases = [
        { viewportWidth: 1024, topBarHeightPx: 58, secondaryToolbarRows: 2, safeAreaTopPx: 0 },
        { viewportWidth: 1200, topBarHeightPx: 60, secondaryToolbarRows: 2, safeAreaTopPx: 0 },
        { viewportWidth: 1366, topBarHeightPx: 58, secondaryToolbarRows: 2, safeAreaTopPx: 0 },
      ];

      for (const input of laptopCases) {
        const result = computeTopHudSafeOffsets(input);
        const expectedBarBottom =
          input.topBarHeightPx + input.secondaryToolbarRows * SECONDARY_TOOLBAR_ROW_HEIGHT_PX;

        expect(result.isCompactViewport).toBe(false);
        expect(result.maxRightCardWidthPx).toBe(
          input.viewportWidth < 1280
            ? MAX_RIGHT_CARD_WIDTH_LAPTOP_PX
            : MAX_RIGHT_CARD_WIDTH_DESKTOP_PX,
        );
        expect(result.topRightCardOffsetPx).toBeGreaterThan(
          input.topBarHeightPx + input.secondaryToolbarRows,
        );
        expect(result.topRightCardOffsetPx - expectedBarBottom).toBeGreaterThanOrEqual(
          MIN_TOP_HUD_VERTICAL_GAP_PX,
        );
        expect(result.topLeftCardOffsetPx).toBeGreaterThanOrEqual(
          expectedBarBottom + MIN_TOP_HUD_VERTICAL_GAP_PX,
        );
      }
    });

    it('returns strictly non-overlapping offsets and bounded width for narrow mobile viewports (360px–480px)', () => {
      const mobileCases = [
        { viewportWidth: 360, topBarHeightPx: 92, secondaryToolbarRows: 3, safeAreaTopPx: 24 },
        { viewportWidth: 390, topBarHeightPx: 88, secondaryToolbarRows: 2, safeAreaTopPx: 44 },
        { viewportWidth: 480, topBarHeightPx: 72, secondaryToolbarRows: 2, safeAreaTopPx: 0 },
      ];

      for (const input of mobileCases) {
        const result = computeTopHudSafeOffsets(input);
        const expectedBarBottom =
          input.safeAreaTopPx +
          input.topBarHeightPx +
          input.secondaryToolbarRows * SECONDARY_TOOLBAR_ROW_HEIGHT_PX;

        expect(result.isCompactViewport).toBe(true);
        expect(result.maxRightCardWidthPx).toBeLessThan(input.viewportWidth);
        expect(result.maxRightCardWidthPx).toBeGreaterThanOrEqual(220);
        expect(result.topRightCardOffsetPx).toBeGreaterThan(
          input.topBarHeightPx + input.secondaryToolbarRows,
        );
        expect(result.topRightCardOffsetPx - expectedBarBottom).toBeGreaterThanOrEqual(
          MIN_TOP_HUD_VERTICAL_GAP_PX,
        );
        expect(result.topLeftCardOffsetPx - expectedBarBottom).toBeGreaterThanOrEqual(
          MIN_TOP_HUD_VERTICAL_GAP_PX,
        );
      }
    });

    it('supports pre-measured combined top-stack height (secondaryToolbarRows = 0) with >= 12px gap', () => {
      const result = computeTopHudSafeOffsets({
        viewportWidth: 1280,
        topBarHeightPx: 112,
        secondaryToolbarRows: 0,
        safeAreaTopPx: 0,
      });

      expect(result.topRightCardOffsetPx).toBeGreaterThanOrEqual(
        112 + MIN_TOP_HUD_VERTICAL_GAP_PX,
      );
      expect(result.topLeftCardOffsetPx).toBeGreaterThanOrEqual(
        112 + MIN_TOP_HUD_VERTICAL_GAP_PX,
      );
    });

    it('uses safe defaults when optional heights and row counts are omitted', () => {
      const mobile = computeTopHudSafeOffsets({ viewportWidth: 375 });
      const laptop = computeTopHudSafeOffsets({ viewportWidth: 1024 });
      const desktop = computeTopHudSafeOffsets({ viewportWidth: 1440 });

      expect(mobile.isCompactViewport).toBe(true);
      expect(mobile.topRightCardOffsetPx).toBeGreaterThanOrEqual(
        DEFAULT_TOP_BAR_HEIGHT_COMPACT_PX + 2 * SECONDARY_TOOLBAR_ROW_HEIGHT_PX + MIN_TOP_HUD_VERTICAL_GAP_PX,
      );

      expect(laptop.isCompactViewport).toBe(false);
      expect(laptop.topRightCardOffsetPx).toBeGreaterThanOrEqual(
        DEFAULT_TOP_BAR_HEIGHT_LAPTOP_PX + 2 * SECONDARY_TOOLBAR_ROW_HEIGHT_PX + MIN_TOP_HUD_VERTICAL_GAP_PX,
      );

      expect(desktop.isCompactViewport).toBe(false);
      expect(desktop.topRightCardOffsetPx).toBeGreaterThanOrEqual(
        DEFAULT_TOP_BAR_HEIGHT_DESKTOP_PX + 1 * SECONDARY_TOOLBAR_ROW_HEIGHT_PX + MIN_TOP_HUD_VERTICAL_GAP_PX,
      );
    });
  });

  describe('defensive numeric sanitization', () => {
    it('falls back safely when viewportWidth is NaN, negative, zero, or non-finite', () => {
      const invalidWidths = [
        Number.NaN,
        0,
        -1,
        -360,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
      ];
      const expectedDefault = computeTopHudSafeOffsets({
        viewportWidth: DEFAULT_TOP_HUD_VIEWPORT_WIDTH_PX,
      });

      for (const badWidth of invalidWidths) {
        const result = computeTopHudSafeOffsets({ viewportWidth: badWidth });
        expect(Number.isFinite(result.topRightCardOffsetPx)).toBe(true);
        expect(Number.isFinite(result.topLeftCardOffsetPx)).toBe(true);
        expect(Number.isFinite(result.maxRightCardWidthPx)).toBe(true);
        expect(result.topRightCardOffsetPx).toBeGreaterThan(0);
        expect(result.topLeftCardOffsetPx).toBeGreaterThan(0);
        expect(result.maxRightCardWidthPx).toBeGreaterThan(0);
        expect(result).toEqual(expectedDefault);
      }
    });

    it('guards NaN, negative, and Infinity on optional numeric inputs', () => {
      const result = computeTopHudSafeOffsets({
        viewportWidth: 1280,
        topBarHeightPx: Number.NaN,
        secondaryToolbarRows: -3,
        safeAreaTopPx: Number.POSITIVE_INFINITY,
      });

      expect(result.isCompactViewport).toBe(false);
      expect(Number.isFinite(result.topRightCardOffsetPx)).toBe(true);
      expect(Number.isFinite(result.topLeftCardOffsetPx)).toBe(true);
      expect(Number.isFinite(result.maxRightCardWidthPx)).toBe(true);
      expect(result.topRightCardOffsetPx).toBeGreaterThanOrEqual(
        DEFAULT_TOP_BAR_HEIGHT_DESKTOP_PX + MIN_TOP_HUD_VERTICAL_GAP_PX,
      );
      expect(result.maxRightCardWidthPx).toBe(MAX_RIGHT_CARD_WIDTH_DESKTOP_PX);
    });

    it('handles zero or negative topBarHeightPx safely by falling back to viewport-tier defaults', () => {
      const zeroBar = computeTopHudSafeOffsets({
        viewportWidth: 1024,
        topBarHeightPx: 0,
        secondaryToolbarRows: 1,
      });
      const negativeBar = computeTopHudSafeOffsets({
        viewportWidth: 1024,
        topBarHeightPx: -50,
        secondaryToolbarRows: 1,
      });

      expect(zeroBar).toEqual(negativeBar);
      expect(zeroBar.topRightCardOffsetPx).toBeGreaterThanOrEqual(
        DEFAULT_TOP_BAR_HEIGHT_LAPTOP_PX + SECONDARY_TOOLBAR_ROW_HEIGHT_PX + MIN_TOP_HUD_VERTICAL_GAP_PX,
      );
    });
  });
});
