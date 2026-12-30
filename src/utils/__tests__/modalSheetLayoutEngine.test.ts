import { describe, expect, it } from 'vitest';
import {
  BOTTOM_SHEET_MAX_HEIGHT_STYLE,
  BOTTOM_SHEET_MAX_WIDTH_CLASS,
  CENTERED_DIALOG_MAX_HEIGHT_STYLE,
  MAX_MODAL_Z_INDEX,
  MIN_MODAL_Z_INDEX,
  MODAL_BODY_SCROLL_CLASS,
  clampModalZIndex,
  resolveModalLayoutSpec,
  type ModalSizeVariant,
} from '../modalSheetLayoutEngine';
import { resolveViewportMetrics, type ViewportMetrics } from '../touchViewportGuardEngine';

describe('modalSheetLayoutEngine', () => {
  describe('resolveModalLayoutSpec', () => {
    it('switches to bottom_sheet on compact_mobile and on any isShortViewport', () => {
      const compactMobile = resolveViewportMetrics(390, 844);
      const mobileLayout = resolveModalLayoutSpec(compactMobile, 'lg');

      expect(mobileLayout.presentation).toBe('bottom_sheet');
      expect(mobileLayout.maxWidthClass).toBe(BOTTOM_SHEET_MAX_WIDTH_CLASS);
      expect(mobileLayout.maxHeightStyle).toBe(BOTTOM_SHEET_MAX_HEIGHT_STYLE);
      expect(mobileLayout.maxHeightStyle).toContain('100dvh');
      expect(mobileLayout.bodyScrollClass).toBe(MODAL_BODY_SCROLL_CLASS);
      expect(mobileLayout.stickyHeaderClass.trim().length).toBeGreaterThan(0);
      expect(mobileLayout.stickyFooterClass.trim().length).toBeGreaterThan(0);

      // Landscape phone (tablet width, short viewport height) -> bottom_sheet
      const shortLandscapeTablet = resolveViewportMetrics(844, 390);
      expect(shortLandscapeTablet.tier).toBe('tablet');
      expect(shortLandscapeTablet.isShortViewport).toBe(true);
      const shortTabletLayout = resolveModalLayoutSpec(shortLandscapeTablet, 'xl');
      expect(shortTabletLayout.presentation).toBe('bottom_sheet');
      expect(shortTabletLayout.maxWidthClass).toBe(BOTTOM_SHEET_MAX_WIDTH_CLASS);
      expect(shortTabletLayout.maxHeightStyle).toBe(BOTTOM_SHEET_MAX_HEIGHT_STYLE);

      // Short desktop window -> bottom_sheet
      const shortDesktop = resolveViewportMetrics(1280, 500);
      expect(shortDesktop.tier).toBe('desktop');
      expect(shortDesktop.isShortViewport).toBe(true);
      const shortDesktopLayout = resolveModalLayoutSpec(shortDesktop, 'sm');
      expect(shortDesktopLayout.presentation).toBe('bottom_sheet');
      expect(shortDesktopLayout.maxHeightStyle).toContain('100dvh');
    });

    it('uses centered_dialog on tablet and desktop with standard viewport height', () => {
      const desktop = resolveViewportMetrics(1440, 900);
      const desktopLayout = resolveModalLayoutSpec(desktop, 'md');

      expect(desktopLayout.presentation).toBe('centered_dialog');
      expect(desktopLayout.maxWidthClass).toBe('max-w-xl');
      expect(desktopLayout.maxHeightStyle).toBe(CENTERED_DIALOG_MAX_HEIGHT_STYLE);
      expect(desktopLayout.maxHeightStyle).toContain('dvh');
      expect(desktopLayout.bodyScrollClass).toContain('overflow-y-auto');
      expect(desktopLayout.bodyScrollClass).toContain('overscroll-contain');
      expect(desktopLayout.bodyScrollClass).toContain('min-h-0');

      const tablet = resolveViewportMetrics(900, 1024);
      const tabletLayout = resolveModalLayoutSpec(tablet, 'lg');
      expect(tabletLayout.presentation).toBe('centered_dialog');
      expect(tabletLayout.maxWidthClass).toBe('max-w-3xl');
      expect(tabletLayout.maxHeightStyle).toBe(CENTERED_DIALOG_MAX_HEIGHT_STYLE);
    });

    it('maps every ModalSizeVariant to deterministic non-empty maxWidthClass and dvh maxHeightStyle', () => {
      const desktop = resolveViewportMetrics(1440, 900);
      const mobile = resolveViewportMetrics(390, 844);

      const expectedDesktopWidths: Record<ModalSizeVariant, string> = {
        sm: 'max-w-md',
        md: 'max-w-xl',
        lg: 'max-w-3xl',
        xl: 'max-w-5xl',
        full: 'max-w-6xl',
      };

      const variants: ModalSizeVariant[] = ['sm', 'md', 'lg', 'xl', 'full'];

      for (const variant of variants) {
        const desktopSpec = resolveModalLayoutSpec(desktop, variant);
        expect(desktopSpec.presentation).toBe('centered_dialog');
        expect(desktopSpec.maxWidthClass).toBe(expectedDesktopWidths[variant]);
        expect(desktopSpec.maxWidthClass.trim().length).toBeGreaterThan(0);
        expect(desktopSpec.maxHeightStyle).toContain('dvh');
        expect(desktopSpec.bodyScrollClass).toBe(MODAL_BODY_SCROLL_CLASS);
        expect(desktopSpec.stickyHeaderClass).toContain('sticky');
        expect(desktopSpec.stickyFooterClass).toContain('sticky');

        const mobileSpec = resolveModalLayoutSpec(mobile, variant);
        expect(mobileSpec.presentation).toBe('bottom_sheet');
        expect(mobileSpec.maxWidthClass).toBe(BOTTOM_SHEET_MAX_WIDTH_CLASS);
        expect(mobileSpec.maxWidthClass.trim().length).toBeGreaterThan(0);
        expect(mobileSpec.maxHeightStyle).toContain('100dvh');
        expect(mobileSpec.bodyScrollClass).toBe(MODAL_BODY_SCROLL_CLASS);
      }

      // Defaults to 'md' when size is omitted
      expect(resolveModalLayoutSpec(desktop)).toEqual(resolveModalLayoutSpec(desktop, 'md'));
    });

    it('handles malformed or invalid viewport metrics safely without throwing', () => {
      const brokenMetrics = {
        width: Number.NaN,
        height: -10,
        tier: 'unknown' as ViewportMetrics['tier'],
        isLandscape: false,
        isShortViewport: false,
      };
      const spec = resolveModalLayoutSpec(brokenMetrics, 'md');
      expect(spec.presentation).toBe('bottom_sheet');
      expect(spec.maxHeightStyle).toContain('100dvh');
      expect(spec.bodyScrollClass).toBe(MODAL_BODY_SCROLL_CLASS);
    });
  });

  describe('clampModalZIndex', () => {
    it('preserves valid layer indices within [50, 90] and rounds fractional values', () => {
      expect(clampModalZIndex(50)).toBe(50);
      expect(clampModalZIndex(65)).toBe(65);
      expect(clampModalZIndex(90)).toBe(90);
      expect(clampModalZIndex(72.4)).toBe(72);
      expect(clampModalZIndex(72.6)).toBe(73);
    });

    it('sanitizes NaN, negative, non-finite, and extreme values into [50, 90]', () => {
      const invalidOrExtremeInputs = [
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        -999,
        -1,
        0,
        12,
        49,
        91,
        500,
        1_000_000,
      ];

      for (const input of invalidOrExtremeInputs) {
        const clamped = clampModalZIndex(input);
        expect(Number.isFinite(clamped)).toBe(true);
        expect(Number.isInteger(clamped)).toBe(true);
        expect(clamped).toBeGreaterThanOrEqual(MIN_MODAL_Z_INDEX);
        expect(clamped).toBeLessThanOrEqual(MAX_MODAL_Z_INDEX);
      }

      expect(clampModalZIndex(Number.NaN)).toBe(MIN_MODAL_Z_INDEX);
      expect(clampModalZIndex(Number.NEGATIVE_INFINITY)).toBe(MIN_MODAL_Z_INDEX);
      expect(clampModalZIndex(Number.POSITIVE_INFINITY)).toBe(MIN_MODAL_Z_INDEX);
      expect(clampModalZIndex(-42)).toBe(MIN_MODAL_Z_INDEX);
      expect(clampModalZIndex(9999)).toBe(MAX_MODAL_Z_INDEX);
    });
  });
});
