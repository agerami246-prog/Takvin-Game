import { describe, expect, it } from 'vitest';
import {
  CITY_HUD_MIN_FREE_CENTER_RATIO,
  CITY_HUD_MOBILE_MAX_WIDTH_PX,
  CITY_HUD_SHELL_Z_INDEX,
  CITY_SIDE_WIDGETS_MAX_Z_INDEX,
  computeCityHudResponsiveLayout,
  computeHorizontalScrollOverflowEdges,
  createDefaultCitySideWidgetState,
  resolveBottomDockFitSpec,
  resolveCityHudBreakpointTier,
  sanitizeSafeAreaInsets,
  setCitySideWidgetCollapsed,
  toggleCitySideWidget,
} from '../cityHudResponsiveLayout';

describe('cityHudResponsiveLayout', () => {
  describe('resolveCityHudBreakpointTier & default collapsed states', () => {
    it('classifies mobile (< 768px), tablet (768–1199px), and desktop (>= 1200px)', () => {
      expect(resolveCityHudBreakpointTier(360)).toBe('mobile');
      expect(resolveCityHudBreakpointTier(390)).toBe('mobile');
      expect(resolveCityHudBreakpointTier(CITY_HUD_MOBILE_MAX_WIDTH_PX - 1)).toBe('mobile');
      expect(resolveCityHudBreakpointTier(CITY_HUD_MOBILE_MAX_WIDTH_PX)).toBe('tablet');
      expect(resolveCityHudBreakpointTier(1024)).toBe('tablet');
      expect(resolveCityHudBreakpointTier(1200)).toBe('desktop');
      expect(resolveCityHudBreakpointTier(1440)).toBe('desktop');
    });

    it('defaults all side widgets to collapsed on mobile (< 768px) and expanded on >= 768px', () => {
      const mobileDefaults = createDefaultCitySideWidgetState(390);
      expect(mobileDefaults).toEqual({
        world_map: true,
        quest_compass: true,
        level_guidance: true,
        advisor: true,
      });

      const tabletDefaults = createDefaultCitySideWidgetState(768);
      expect(tabletDefaults).toEqual({
        world_map: false,
        quest_compass: false,
        level_guidance: false,
        advisor: false,
      });

      const desktopDefaults = createDefaultCitySideWidgetState(1440);
      expect(desktopDefaults).toEqual({
        world_map: false,
        quest_compass: false,
        level_guidance: false,
        advisor: false,
      });
    });

    it('handles non-finite viewport widths safely without NaN', () => {
      expect(resolveCityHudBreakpointTier(Number.NaN)).toBe('mobile');
      expect(resolveCityHudBreakpointTier(Number.POSITIVE_INFINITY)).toBe('mobile');
      expect(resolveCityHudBreakpointTier(-500)).toBe('mobile');
      expect(createDefaultCitySideWidgetState(Number.NaN).world_map).toBe(true);
    });
  });

  describe('toggleCitySideWidget & setCitySideWidgetCollapsed', () => {
    it('toggles individual widgets immutably without affecting siblings when not exclusive', () => {
      const initial = createDefaultCitySideWidgetState(1440);
      const next = toggleCitySideWidget(initial, 'world_map', false);
      expect(next.world_map).toBe(true);
      expect(next.quest_compass).toBe(false);
      expect(next.level_guidance).toBe(false);
      expect(initial.world_map).toBe(false);
    });

    it('enforces exclusive expansion on mobile so only one side widget opens at a time', () => {
      const initial = createDefaultCitySideWidgetState(390);
      const openMap = toggleCitySideWidget(initial, 'world_map', true);
      expect(openMap).toEqual({
        world_map: false,
        quest_compass: true,
        level_guidance: true,
        advisor: true,
      });

      const openQuest = toggleCitySideWidget(openMap, 'quest_compass', true);
      expect(openQuest).toEqual({
        world_map: true,
        quest_compass: false,
        level_guidance: true,
        advisor: true,
      });

      const collapsedAgain = toggleCitySideWidget(openQuest, 'quest_compass', true);
      expect(collapsedAgain.quest_compass).toBe(true);
    });

    it('supports explicit setCitySideWidgetCollapsed with exclusive mode', () => {
      const initial = createDefaultCitySideWidgetState(390);
      const expandedGuidance = setCitySideWidgetCollapsed(initial, 'level_guidance', false, true);
      expect(expandedGuidance.level_guidance).toBe(false);
      expect(expandedGuidance.world_map).toBe(true);
      expect(expandedGuidance.quest_compass).toBe(true);
      expect(expandedGuidance.advisor).toBe(true);
    });
  });

  describe('computeCityHudResponsiveLayout anti-overlap & free center guarantees', () => {
    it('keeps >= 65% of the central 3D viewport unobstructed on common mobile screens when collapsed', () => {
      const mobileViewports: ReadonlyArray<readonly [number, number]> = [
        [360, 640],
        [375, 667],
        [390, 844],
        [412, 915],
        [430, 932],
      ];

      for (const [w, h] of mobileViewports) {
        const layout = computeCityHudResponsiveLayout({
          viewportWidth: w,
          viewportHeight: h,
          safeArea: { top: 24, bottom: 20, left: 0, right: 0 },
          topBarHeightPx: 60,
          isWorldMapVisible: true,
          isWorldMapCollapsed: true,
          isQuestCompassVisible: true,
          isQuestCompassCollapsed: true,
          isAdvisorVisible: true,
          isAdvisorCollapsed: true,
          hasLevelGuidance: true,
          isLevelGuidanceCollapsed: true,
          isBottomDockVisible: true,
        });

        expect(layout.isMobile).toBe(true);
        expect(layout.defaultWidgetsCollapsed).toBe(true);
        expect(layout.estimatedCenterFreeRatio).toBeGreaterThanOrEqual(
          CITY_HUD_MIN_FREE_CENTER_RATIO,
        );
      }
    });

    it('guarantees strict vertical ordering with zero overlap between top HUD, minimap, quest, and deadlock alert', () => {
      const layout = computeCityHudResponsiveLayout({
        viewportWidth: 390,
        viewportHeight: 844,
        safeArea: { top: 28, bottom: 24 },
        topBarHeightPx: 64,
        isWorldMapVisible: true,
        isWorldMapCollapsed: false,
        isQuestCompassVisible: true,
        isQuestCompassCollapsed: false,
        measuredQuestHeightPx: 74,
      });

      expect(layout.topSafeOffsetPx).toBeGreaterThanOrEqual(28 + 64 + 10);
      expect(layout.questCompassTopPx).toBeGreaterThan(layout.topLeftStackTopPx + 150);
      expect(layout.deadlockAlertTopPx).toBeGreaterThan(layout.questCompassTopPx + 74);
    });

    it('positions Planet3D bottom controls and next-step pill strictly above bottom dock and level guidance card', () => {
      const collapsed = computeCityHudResponsiveLayout({
        viewportWidth: 390,
        viewportHeight: 844,
        safeArea: { bottom: 24 },
        isBottomDockVisible: true,
        hasLevelGuidance: true,
        isLevelGuidanceCollapsed: true,
      });

      const expanded = computeCityHudResponsiveLayout({
        viewportWidth: 390,
        viewportHeight: 844,
        safeArea: { bottom: 24 },
        isBottomDockVisible: true,
        hasLevelGuidance: true,
        isLevelGuidanceCollapsed: false,
        measuredLevelGuidanceHeightPx: 112,
      });

      expect(collapsed.levelGuidanceBottomPx).toBeGreaterThan(
        collapsed.bottomDockOccupiedHeightPx + 24,
      );
      expect(collapsed.planetBottomControlsBottomPx).toBeGreaterThan(
        collapsed.levelGuidanceBottomPx + 44,
      );
      expect(collapsed.nextStepPillBottomPx).toBeGreaterThan(
        collapsed.planetBottomControlsBottomPx + 40,
      );

      // Expanding the level guidance card pushes Planet3D village controls higher so zero overlap occurs
      expect(expanded.planetBottomControlsBottomPx).toBeGreaterThan(
        collapsed.planetBottomControlsBottomPx + 50,
      );
      expect(expanded.nextStepPillBottomPx).toBeGreaterThan(
        expanded.planetBottomControlsBottomPx + 40,
      );
    });

    it('handles NaN, Infinity, and negative inputs deterministically with finite outputs', () => {
      const layout = computeCityHudResponsiveLayout({
        viewportWidth: Number.NaN,
        viewportHeight: Number.NEGATIVE_INFINITY,
        safeArea: { top: -10, bottom: Number.POSITIVE_INFINITY, left: Number.NaN, right: 999 },
        topBarHeightPx: -20,
        bottomDockHeightPx: Number.NaN,
        measuredAdvisorHeightPx: Number.POSITIVE_INFINITY,
        measuredQuestHeightPx: -50,
        measuredLevelGuidanceHeightPx: Number.NaN,
      });

      expect(Number.isFinite(layout.topSafeOffsetPx)).toBe(true);
      expect(Number.isFinite(layout.questCompassTopPx)).toBe(true);
      expect(Number.isFinite(layout.deadlockAlertTopPx)).toBe(true);
      expect(Number.isFinite(layout.planetBottomControlsBottomPx)).toBe(true);
      expect(Number.isFinite(layout.nextStepPillBottomPx)).toBe(true);
      expect(Number.isFinite(layout.estimatedCenterFreeRatio)).toBe(true);
      expect(layout.safeAreaInsets.top).toBe(0);
      expect(layout.safeAreaInsets.right).toBeLessThanOrEqual(120);
      expect(layout.estimatedCenterFreeRatio).toBeGreaterThanOrEqual(0);
      expect(layout.estimatedCenterFreeRatio).toBeLessThanOrEqual(1);
    });
  });

  describe('resolveBottomDockFitSpec & sanitizeSafeAreaInsets', () => {
    it('prevents horizontal clipping on narrow mobile viewports while maintaining >= 44px touch targets', () => {
      const spec360 = resolveBottomDockFitSpec(360, 8, 16);
      expect(spec360.isCompactMobile).toBe(true);
      expect(spec360.showCategoryHeaders).toBe(false);
      expect(spec360.itemMinWidthPx).toBeGreaterThanOrEqual(44);
      expect(spec360.itemMinHeightPx).toBeGreaterThanOrEqual(44);
      expect(spec360.maxContainerWidthPx).toBeLessThanOrEqual(360 - 16);
      expect(spec360.needsHorizontalScroll).toBe(true);

      const specDesktop = resolveBottomDockFitSpec(1440, 8, 0);
      expect(specDesktop.isCompactMobile).toBe(false);
      expect(specDesktop.showCategoryHeaders).toBe(true);
      expect(specDesktop.needsHorizontalScroll).toBe(false);
    });

    it('sanitizes safe-area insets to bounded non-negative integers', () => {
      expect(sanitizeSafeAreaInsets(undefined)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
      expect(sanitizeSafeAreaInsets({ top: 44.6, right: -5, bottom: 200, left: Number.NaN })).toEqual({
        top: 45,
        right: 0,
        bottom: 120,
        left: 0,
      });
    });
  });

  describe('Wave 9 completion: top crisis clearance, side-chip edge lanes, consolidated bottom strip & Zen Mode', () => {
    it('pushes side chips cleanly below an active top crisis banner so zero overlap occurs', () => {
      const withoutCrisis = computeCityHudResponsiveLayout({
        viewportWidth: 390,
        viewportHeight: 844,
        topBarHeightPx: 64,
        hasActiveTopCrisisBanner: false,
      });
      const withCrisis = computeCityHudResponsiveLayout({
        viewportWidth: 390,
        viewportHeight: 844,
        topBarHeightPx: 64,
        hasActiveTopCrisisBanner: true,
        measuredTopCrisisBannerHeightPx: 48,
      });

      expect(withCrisis.topCrisisBannerTopPx).toBe(withoutCrisis.topSafeOffsetPx);
      expect(withCrisis.topLeftStackTopPx).toBeGreaterThanOrEqual(
        withCrisis.topCrisisBannerTopPx + 48 + 8,
      );
      expect(withCrisis.topRightStackTopPx).toBe(withCrisis.topLeftStackTopPx);
      expect(withCrisis.questCompassTopPx).toBeGreaterThan(withCrisis.topLeftStackTopPx + 44);
    });

    it('bounds mobile side-chip width strictly inside edge lane so Dao chip never collides with center', () => {
      const mobile360 = computeCityHudResponsiveLayout({ viewportWidth: 360, viewportHeight: 740 });
      const mobile390 = computeCityHudResponsiveLayout({ viewportWidth: 390, viewportHeight: 844 });

      expect(mobile360.sideChipMaxWidthPx).toBeLessThanOrEqual(Math.floor(360 * 0.46));
      expect(mobile390.sideChipMaxWidthPx).toBeLessThanOrEqual(176);
      expect(mobile390.sideChipMaxWidthPx).toBeGreaterThanOrEqual(132);
    });

    it('merges mobile bottom secondary rows into one consolidated strip directly above the dock', () => {
      const consolidated = computeCityHudResponsiveLayout({
        viewportWidth: 390,
        viewportHeight: 844,
        safeArea: { bottom: 20 },
        isBottomDockVisible: true,
        hasLevelGuidance: true,
        isLevelGuidanceCollapsed: true,
        useConsolidatedMobileBottomBar: true,
      });

      expect(consolidated.consolidatedBottomStripBottomPx).toBe(consolidated.levelGuidanceBottomPx);
      expect(consolidated.planetBottomControlsBottomPx).toBe(
        consolidated.consolidatedBottomStripBottomPx,
      );
      expect(consolidated.nextStepPillBottomPx).toBe(consolidated.consolidatedBottomStripBottomPx);
    });

    it('restores >= 98% unobstructed 3D viewport ratio when Zen Mode (Phase 46) is enabled', () => {
      const zenLayout = computeCityHudResponsiveLayout({
        viewportWidth: 390,
        viewportHeight: 844,
        topBarHeightPx: 72,
        isBottomDockVisible: true,
        hasActiveTopCrisisBanner: true,
        isZenMode: true,
      });

      expect(zenLayout.isZenMode).toBe(true);
      expect(zenLayout.estimatedCenterFreeRatio).toBeGreaterThanOrEqual(0.98);
    });

    it('layers toast banners strictly above all side widgets and HUD shell and anchors info toasts below top glass bar', () => {
      const withInfoToast = computeCityHudResponsiveLayout({
        viewportWidth: 375,
        viewportHeight: 812,
        topBarHeightPx: 64,
        hasActiveTopCrisisBanner: false,
        hasActiveTopInfoToast: true,
      });

      expect(withInfoToast.toastBannerZIndex).toBeGreaterThan(CITY_HUD_SHELL_Z_INDEX);
      expect(withInfoToast.toastBannerZIndex).toBeGreaterThan(CITY_SIDE_WIDGETS_MAX_Z_INDEX);
      expect(withInfoToast.infoToastZIndex).toBeGreaterThan(CITY_HUD_SHELL_Z_INDEX);
      expect(withInfoToast.infoToastZIndex).toBeGreaterThan(CITY_SIDE_WIDGETS_MAX_Z_INDEX);
      expect(withInfoToast.topInfoToastTopPx).toBeGreaterThanOrEqual(64 + 2);
      expect(withInfoToast.topLeftStackTopPx).toBeGreaterThanOrEqual(
        withInfoToast.topInfoToastTopPx + 42,
      );
      expect(withInfoToast.topRightStackTopPx).toBe(withInfoToast.topLeftStackTopPx);
    });

    it('detects horizontal scroll overflow edges cleanly in RTL, LTR, and non-finite inputs for 360–430px dock edge fade', () => {
      // RTL initial state (scrolled at right start = 0): trailing left edge overflows
      expect(computeHorizontalScrollOverflowEdges(0, 520, 360, true)).toEqual({
        hasLeftOverflow: true,
        hasRightOverflow: false,
      });

      // RTL mid-scroll (negative scrollLeft in Chromium/Firefox): both edges overflow
      expect(computeHorizontalScrollOverflowEdges(-80, 520, 360, true)).toEqual({
        hasLeftOverflow: true,
        hasRightOverflow: true,
      });

      // RTL scrolled fully to left end: only right edge overflows
      expect(computeHorizontalScrollOverflowEdges(-160, 520, 360, true)).toEqual({
        hasLeftOverflow: false,
        hasRightOverflow: true,
      });

      // LTR initial state: trailing right edge overflows
      expect(computeHorizontalScrollOverflowEdges(0, 520, 360, false)).toEqual({
        hasLeftOverflow: false,
        hasRightOverflow: true,
      });

      // Fits without overflow or non-finite inputs
      expect(computeHorizontalScrollOverflowEdges(0, 320, 360, true)).toEqual({
        hasLeftOverflow: false,
        hasRightOverflow: false,
      });
      expect(
        computeHorizontalScrollOverflowEdges(Number.NaN, Number.POSITIVE_INFINITY, 360, true),
      ).toEqual({
        hasLeftOverflow: false,
        hasRightOverflow: false,
      });
    });
  });
});
