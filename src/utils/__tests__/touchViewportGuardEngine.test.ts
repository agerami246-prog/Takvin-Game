import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VIEWPORT_HEIGHT,
  DEFAULT_VIEWPORT_WIDTH,
  resolveHudScaleClass,
  resolveViewportMetrics,
  shouldBlockCanvasPointerInput,
  shouldUpdateViewportMetrics,
  type PointerInteractionContext,
  type ViewportTier,
} from '../touchViewportGuardEngine';

describe('touchViewportGuardEngine', () => {
  describe('resolveViewportMetrics', () => {
    it('classifies compact_mobile, tablet, and desktop tiers accurately across boundaries', () => {
      const mobile = resolveViewportMetrics(390, 844);
      expect(mobile).toEqual({
        width: 390,
        height: 844,
        tier: 'compact_mobile',
        isLandscape: false,
        isShortViewport: false,
      });

      const mobileEdge = resolveViewportMetrics(767, 900);
      expect(mobileEdge.tier).toBe('compact_mobile');

      const tabletStart = resolveViewportMetrics(768, 1024);
      expect(tabletStart.tier).toBe('tablet');

      const tabletEdge = resolveViewportMetrics(1179, 820);
      expect(tabletEdge.tier).toBe('tablet');

      const desktopStart = resolveViewportMetrics(1180, 820);
      expect(desktopStart.tier).toBe('desktop');

      const desktopWide = resolveViewportMetrics(1920, 1080);
      expect(desktopWide).toEqual({
        width: 1920,
        height: 1080,
        tier: 'desktop',
        isLandscape: true,
        isShortViewport: false,
      });
    });

    it('detects isLandscape and isShortViewport accurately', () => {
      const landscapePhone = resolveViewportMetrics(844, 390);
      expect(landscapePhone.tier).toBe('tablet');
      expect(landscapePhone.isLandscape).toBe(true);
      expect(landscapePhone.isShortViewport).toBe(true);

      const squareShort = resolveViewportMetrics(559, 559);
      expect(squareShort.isLandscape).toBe(false);
      expect(squareShort.isShortViewport).toBe(true);

      const exactHeightBoundary = resolveViewportMetrics(900, 560);
      expect(exactHeightBoundary.isLandscape).toBe(true);
      expect(exactHeightBoundary.isShortViewport).toBe(false);
    });

    it('sanitizes NaN, 0, negative, and non-finite inputs to safe 390x844 defaults', () => {
      const expectedDefault = {
        width: DEFAULT_VIEWPORT_WIDTH,
        height: DEFAULT_VIEWPORT_HEIGHT,
        tier: 'compact_mobile' as ViewportTier,
        isLandscape: false,
        isShortViewport: false,
      };

      expect(resolveViewportMetrics(Number.NaN, Number.NaN)).toEqual(expectedDefault);
      expect(resolveViewportMetrics(0, 0)).toEqual(expectedDefault);
      expect(resolveViewportMetrics(-100, -100)).toEqual(expectedDefault);
      expect(resolveViewportMetrics(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY)).toEqual(
        expectedDefault,
      );

      // Partial invalid inputs sanitize only the invalid axis
      expect(resolveViewportMetrics(Number.NaN, 500)).toEqual({
        width: 390,
        height: 500,
        tier: 'compact_mobile',
        isLandscape: false,
        isShortViewport: true,
      });
      expect(resolveViewportMetrics(1280, -100)).toEqual({
        width: 1280,
        height: 844,
        tier: 'desktop',
        isLandscape: true,
        isShortViewport: false,
      });
    });
  });

  describe('shouldBlockCanvasPointerInput', () => {
    it('returns true when any modal, drawer, or HUD drag flag is active', () => {
      const blockingCases: PointerInteractionContext[] = [
        { isModalOpen: true, isDrawerOpen: false, isHudDragging: false },
        { isModalOpen: false, isDrawerOpen: true, isHudDragging: false },
        { isModalOpen: false, isDrawerOpen: false, isHudDragging: true },
        { isModalOpen: true, isDrawerOpen: true, isHudDragging: false },
        { isModalOpen: true, isDrawerOpen: false, isHudDragging: true },
        { isModalOpen: false, isDrawerOpen: true, isHudDragging: true },
        { isModalOpen: true, isDrawerOpen: true, isHudDragging: true },
      ];

      for (const ctx of blockingCases) {
        expect(shouldBlockCanvasPointerInput(ctx)).toBe(true);
      }
    });

    it('returns false only when all overlay and HUD drag flags are inactive', () => {
      expect(
        shouldBlockCanvasPointerInput({
          isModalOpen: false,
          isDrawerOpen: false,
          isHudDragging: false,
        }),
      ).toBe(false);
    });
  });

  describe('resolveHudScaleClass', () => {
    it('returns non-empty deterministic class strings for all viewport tiers and short viewports', () => {
      const mobileNormal = resolveViewportMetrics(390, 844);
      const mobileShort = resolveViewportMetrics(640, 400);
      const tabletNormal = resolveViewportMetrics(900, 1024);
      const tabletShort = resolveViewportMetrics(844, 390);
      const desktopNormal = resolveViewportMetrics(1440, 900);
      const desktopShort = resolveViewportMetrics(1280, 500);

      const results = [
        resolveHudScaleClass(mobileNormal),
        resolveHudScaleClass(mobileShort),
        resolveHudScaleClass(tabletNormal),
        resolveHudScaleClass(tabletShort),
        resolveHudScaleClass(desktopNormal),
        resolveHudScaleClass(desktopShort),
      ];

      for (const cls of results) {
        expect(typeof cls).toBe('string');
        expect(cls.trim().length).toBeGreaterThan(0);
      }

      // Determinism check
      expect(resolveHudScaleClass(mobileNormal)).toBe(resolveHudScaleClass(mobileNormal));
      expect(resolveHudScaleClass(tabletNormal)).toBe(resolveHudScaleClass(tabletNormal));
      expect(resolveHudScaleClass(desktopNormal)).toBe(resolveHudScaleClass(desktopNormal));

      // Distinct classes across tiers and compact/short variants
      expect(resolveHudScaleClass(mobileNormal)).not.toBe(resolveHudScaleClass(desktopNormal));
      expect(resolveHudScaleClass(mobileNormal)).not.toBe(resolveHudScaleClass(mobileShort));
      expect(resolveHudScaleClass(tabletNormal)).not.toBe(resolveHudScaleClass(desktopNormal));
    });
  });

  describe('shouldUpdateViewportMetrics', () => {
    it('suppresses small (<16px) same-tier resizes and allows >=16px or tier/orientation changes', () => {
      const base = resolveViewportMetrics(390, 844);
      const tinyDelta = resolveViewportMetrics(402, 855);
      expect(shouldUpdateViewportMetrics(base, tinyDelta)).toBe(false);

      const significantDelta = resolveViewportMetrics(406, 844);
      expect(shouldUpdateViewportMetrics(base, significantDelta)).toBe(true);

      const tierBoundary = resolveViewportMetrics(767, 844);
      const crossedToTablet = resolveViewportMetrics(768, 844);
      expect(shouldUpdateViewportMetrics(tierBoundary, crossedToTablet)).toBe(true);

      const shortBoundary = resolveViewportMetrics(900, 560);
      const crossedToShort = resolveViewportMetrics(900, 559);
      expect(shouldUpdateViewportMetrics(shortBoundary, crossedToShort)).toBe(true);
    });
  });
});
