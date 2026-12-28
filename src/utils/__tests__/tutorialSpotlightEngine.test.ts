import { describe, expect, it } from 'vitest';
import { createInitialGameSave } from '../../services/gameService';
import {
  advanceTutorialSessionStep,
  beginTutorialReplayFromSettings,
  computeSpotlightLayout,
  createInitialTutorialSessionState,
  dismissTutorialSession,
  getSpotlightStepCopy,
  resolveTutorialInputMode,
  shouldShowStartTutorial,
  SPOTLIGHT_TUTORIAL_STEP_COUNT,
} from '../tutorialSpotlightEngine';

describe('tutorialSpotlightEngine', () => {
  describe('resolveTutorialInputMode (Desktop/Windows vs Mobile/Touch)', () => {
    it('detects desktop when matchMedia(pointer: fine) is true and not touch-only', () => {
      const mode = resolveTutorialInputMode({
        matchMedia: (query) => ({
          matches: query === '(pointer: fine)' || query === '(any-pointer: fine)',
        }),
        maxTouchPoints: 0,
        hasTouchStart: false,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      });
      expect(mode).toBe('desktop');
    });

    it('detects desktop on Windows touch-enabled laptops when primary pointer is fine', () => {
      const mode = resolveTutorialInputMode({
        pointerFineMatches: true,
        pointerCoarseMatches: false,
        maxTouchPoints: 10,
        hasTouchStart: true,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      });
      expect(mode).toBe('desktop');
    });

    it('detects desktop inside Tauri desktop environment', () => {
      const mode = resolveTutorialInputMode({
        isTauri: true,
        pointerFineMatches: true,
        maxTouchPoints: 0,
      });
      expect(mode).toBe('desktop');
    });

    it('detects touch on Android/iOS mobile devices and Capacitor native', () => {
      expect(
        resolveTutorialInputMode({
          pointerFineMatches: false,
          anyPointerFineMatches: false,
          pointerCoarseMatches: true,
          hoverMatches: false,
          maxTouchPoints: 5,
          hasTouchStart: true,
          userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile',
        }),
      ).toBe('touch');

      expect(
        resolveTutorialInputMode({
          isCapacitorNative: true,
          maxTouchPoints: 5,
        }),
      ).toBe('touch');
    });

    it('dynamically switches from touch to desktop when a mouse is used on a touchscreen laptop', () => {
      const tabletMode = resolveTutorialInputMode({
        pointerFineMatches: false,
        anyPointerFineMatches: true,
        pointerCoarseMatches: true,
        hoverMatches: false,
        maxTouchPoints: 10,
        hasTouchStart: true,
        lastObservedPointerType: 'touch',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      });
      expect(tabletMode).toBe('touch');

      const switchedToMouse = resolveTutorialInputMode({
        pointerFineMatches: false,
        anyPointerFineMatches: true,
        pointerCoarseMatches: true,
        hoverMatches: false,
        maxTouchPoints: 10,
        hasTouchStart: true,
        lastObservedPointerType: 'mouse',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      });
      expect(switchedToMouse).toBe('desktop');
    });

    it('handles non-finite values and missing window APIs safely', () => {
      expect(() =>
        resolveTutorialInputMode({
          maxTouchPoints: Number.NaN,
          viewportWidth: Number.POSITIVE_INFINITY,
          matchMedia: null,
        }),
      ).not.toThrow();
    });
  });

  describe('4-step Windows/Desktop vs Touch visual and text adaptation', () => {
    it('shows mouse visual, drag/zoom lines, Esc hint, and «فهمیدم» CTA on Step 1 in desktop mode', () => {
      const step1Desktop = getSpotlightStepCopy(0, 'desktop');

      expect(step1Desktop.key).toBe('camera');
      expect(step1Desktop.visualMode).toBe('mouse');
      expect(step1Desktop.targetId).toBeNull();
      expect(step1Desktop.controlHintsFa).toContain('کلیک چپ و کشیدن ماوس: چرخاندن سیاره');
      expect(step1Desktop.controlHintsFa).toContain('غلتک (اسکرول) ماوس: نزدیک و دور کردن (زوم)');
      expect(step1Desktop.escHintFa).toContain('Esc');
      expect(step1Desktop.primaryCtaLabelFa).toBe('فهمیدم');
      expect(step1Desktop.canAutoAdvanceOnCanvasGesture).toBe(true);
    });

    it('shows touch gesture visual without Esc keyboard hint on Step 1 in touch mode', () => {
      const step1Touch = getSpotlightStepCopy(0, 'touch');

      expect(step1Touch.visualMode).toBe('touch');
      expect(step1Touch.escHintFa).toBeNull();
      expect(step1Touch.primaryCtaLabelFa).toBe('فهمیدم');
    });

    it('adapts Step 2 (terraforming) copy from finger drag to mouse click-and-drag on desktop', () => {
      const step2Touch = getSpotlightStepCopy(1, 'touch');
      const step2Desktop = getSpotlightStepCopy(1, 'desktop');

      expect(step2Touch.targetId).toBe('btn-terraform');
      expect(step2Touch.descriptionFa).toContain('با انگشت روی سیاره بکش');

      expect(step2Desktop.targetId).toBe('btn-terraform');
      expect(step2Desktop.descriptionFa).toBe(
        'اینجا کلیک کن و با نگه داشتن کلیک چپ روی سیاره بکش',
      );
      expect(step2Desktop.descriptionFa).not.toContain('انگشت');
    });

    it('uses click phrasing and targets dock buttons in Steps 3 and 4 on desktop', () => {
      const step3Desktop = getSpotlightStepCopy(2, 'desktop');
      const step4Desktop = getSpotlightStepCopy(3, 'desktop');

      expect(step3Desktop.targetId).toBe('btn-build');
      expect(step3Desktop.descriptionFa).toContain('کلیک');
      expect(step3Desktop.descriptionFa).not.toContain('انگشت');

      expect(step4Desktop.targetId).toBe('btn-cards');
      expect(step4Desktop.descriptionFa).toContain('کلیک');
      expect(step4Desktop.primaryCtaLabelFa).toBe('پایان');
    });
  });

  describe('computeSpotlightLayout (mobile 360px-430px & desktop resize safety)', () => {
    it('clamps cutout, card, and downward arrow strictly inside 360px mobile and 1440px desktop viewports', () => {
      const mobileLayout = computeSpotlightLayout({
        viewportWidth: 360,
        viewportHeight: 740,
        targetRect: { top: 660, left: 8, width: 52, height: 52, right: 60, bottom: 712 },
        cardHeightEstimate: 210,
      });

      expect(mobileLayout.hole).not.toBeNull();
      expect(mobileLayout.card.left).toBeGreaterThanOrEqual(12);
      expect(mobileLayout.card.left + mobileLayout.card.width).toBeLessThanOrEqual(360 - 12);
      expect(mobileLayout.card.top).toBeGreaterThanOrEqual(12);
      expect(mobileLayout.card.top + 210).toBeLessThanOrEqual(740 - 12);
      expect(mobileLayout.arrow.direction).toBe('down');
      expect(mobileLayout.arrow.offsetPx).toBeGreaterThanOrEqual(22);
      expect(mobileLayout.arrow.offsetPx).toBeLessThanOrEqual(mobileLayout.card.width - 22);

      // Simulate window resize to desktop (1440x900) with button repositioned near center-right
      const desktopResized = computeSpotlightLayout({
        viewportWidth: 1440,
        viewportHeight: 900,
        targetRect: { top: 820, left: 1020, width: 64, height: 56, right: 1084, bottom: 876 },
        cardHeightEstimate: 210,
      });

      expect(desktopResized.hole?.left).toBe(1012);
      expect(desktopResized.card.left).toBeGreaterThanOrEqual(12);
      expect(desktopResized.card.left + desktopResized.card.width).toBeLessThanOrEqual(1440 - 12);
      expect(desktopResized.arrow.direction).toBe('down');
      expect(desktopResized.arrow.offsetPx).toBeGreaterThan(22);
    });

    it('guards against NaN, Infinity, and negative rects without throwing', () => {
      const safe = computeSpotlightLayout({
        viewportWidth: Number.NaN,
        viewportHeight: Number.NEGATIVE_INFINITY,
        targetRect: {
          top: Number.NaN,
          left: -20,
          width: 40,
          height: 40,
          right: 20,
          bottom: 20,
        },
        cardHeightEstimate: Number.POSITIVE_INFINITY,
      });

      expect(Number.isFinite(safe.card.left)).toBe(true);
      expect(Number.isFinite(safe.card.top)).toBe(true);
      expect(Number.isFinite(safe.card.width)).toBe(true);
      expect(safe.hole).toBeNull();
    });
  });

  describe('Settings Replay without harming save progression', () => {
    it('replays the 4-step guide at any player level while leaving schemaVersion: 2 and save data intact', () => {
      const baseSave = createInitialGameSave('save_win_42', 'user_win', 'تهران', 'seed_1');
      const advancedSave = {
        ...baseSave,
        playerLevel: 8,
        gold: 5400,
        diamonds: 120,
        tutorialCompleted: true,
        villagePlots: [{ plotId: 'plot_1', kind: 'house' as const, builtAt: '2026-01-01T00:00:00.000Z' }],
      };
      const saveBefore = JSON.stringify(advancedSave);

      const initialSession = createInitialTutorialSessionState({
        isInitiallyDone: true,
        storedStepIndex: 0,
      });
      expect(
        shouldShowStartTutorial(initialSession, {
          isGenesisPlaying: false,
          isInteractiveGuideOpen: false,
          playerLevel: advancedSave.playerLevel,
        }),
      ).toBe(false);

      const { session: replaySession, saveUntouchedCheck } = beginTutorialReplayFromSettings(
        advancedSave,
        { builtPlotsCount: 1, cardIndex: 12 },
      );

      expect(replaySession.stepIndex).toBe(0);
      expect(replaySession.isDismissed).toBe(false);
      expect(replaySession.isReplay).toBe(true);
      expect(replaySession.baselineBuiltPlotsCount).toBe(1);
      expect(replaySession.baselineCardIndex).toBe(12);

      // Replay must be visible even for level 8 saves
      expect(
        shouldShowStartTutorial(replaySession, {
          isGenesisPlaying: false,
          isInteractiveGuideOpen: false,
          playerLevel: advancedSave.playerLevel,
        }),
      ).toBe(true);

      // Walk through all 4 steps and complete
      let s = replaySession;
      for (let i = 0; i < SPOTLIGHT_TUTORIAL_STEP_COUNT; i += 1) {
        s = advanceTutorialSessionStep(s);
      }
      expect(s.isDismissed).toBe(true);
      expect(s.isReplay).toBe(false);

      // Dismissing early also exits replay cleanly
      const dismissed = dismissTutorialSession(replaySession);
      expect(dismissed.isDismissed).toBe(true);
      expect(dismissed.isReplay).toBe(false);

      // Save integrity 100% preserved
      expect(saveUntouchedCheck.schemaVersion).toBe(2);
      expect(saveUntouchedCheck.saveId).toBe('save_win_42');
      expect(saveUntouchedCheck.tutorialCompleted).toBe(true);
      expect(saveUntouchedCheck.playerLevel).toBe(8);
      expect(JSON.stringify(advancedSave)).toBe(saveBefore);
    });
  });
});
