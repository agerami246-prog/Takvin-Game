import { describe, expect, it } from 'vitest';
import {
  CITY_CRISIS_BANNER_Z_INDEX,
  CITY_INFO_TOAST_Z_INDEX,
  formatToastPersianCount,
  resolveCityToastBannerLayout,
  resolveCompactCrisisActionLabel,
} from '../cityToastBannerEngine';

describe('cityToastBannerEngine (Phase 42)', () => {
  it('enforces pointer-events: none for info toasts and pointer-events: auto for actionable crises', () => {
    const mobileWithCrisis = resolveCityToastBannerLayout({
      isMobile: true,
      topOffsetPx: 88,
      hasCrisisAlert: true,
      crisisBannerHeightPx: 48,
      totalDetectedCrises: 3,
    });

    expect(mobileWithCrisis.crisisPointerEvents).toBe('auto');
    expect(mobileWithCrisis.infoPointerEvents).toBe('none');
    expect(mobileWithCrisis.compactSingleRow).toBe(true);
    expect(mobileWithCrisis.crisisTopPx).toBe(88);
    expect(mobileWithCrisis.infoTopPx).toBeGreaterThanOrEqual(88 + 48 + 8);
    expect(mobileWithCrisis.extraCrisisCount).toBe(2);
    expect(mobileWithCrisis.estimatedCrisisHeightPx).toBe(48);
  });

  it('places info toast directly at topOffsetPx when no crisis banner is active', () => {
    const layout = resolveCityToastBannerLayout({
      isMobile: false,
      topOffsetPx: 72,
      hasCrisisAlert: false,
      totalDetectedCrises: 0,
    });

    expect(layout.crisisTopPx).toBe(72);
    expect(layout.infoTopPx).toBe(72);
    expect(layout.infoPointerEvents).toBe('none');
    expect(layout.compactSingleRow).toBe(false);
    expect(layout.estimatedCrisisHeightPx).toBe(0);
    expect(layout.extraCrisisCount).toBe(0);
  });

  it('guards NaN, Infinity, and negative inputs deterministically', () => {
    const layout = resolveCityToastBannerLayout({
      isMobile: true,
      topOffsetPx: Number.NaN,
      hasCrisisAlert: true,
      crisisBannerHeightPx: Number.POSITIVE_INFINITY,
      totalDetectedCrises: -10,
    });

    expect(Number.isFinite(layout.crisisTopPx)).toBe(true);
    expect(Number.isFinite(layout.infoTopPx)).toBe(true);
    expect(layout.crisisTopPx).toBeGreaterThanOrEqual(8);
    expect(layout.infoTopPx).toBeGreaterThan(layout.crisisTopPx);
    expect(layout.extraCrisisCount).toBe(0);
  });

  it('shortens long crisis action labels on mobile while preserving full labels on desktop', () => {
    const waterCrisis = {
      actionKey: 'build' as const,
      actionLabelFa: 'ساخت آسیاب و تأمین آب',
    };

    expect(resolveCompactCrisisActionLabel(waterCrisis, false)).toBe('ساخت آسیاب و تأمین آب');
    expect(resolveCompactCrisisActionLabel(waterCrisis, true)).toBe('ساخت‌وساز');

    const shortLabel = {
      actionKey: 'market' as const,
      actionLabelFa: 'ورود به بازار',
    };
    expect(resolveCompactCrisisActionLabel(shortLabel, true)).toBe('ورود به بازار');
  });

  it('formats Persian counts safely for positive, zero, negative, and non-finite numbers', () => {
    expect(formatToastPersianCount(3).length).toBeGreaterThan(0);
    expect(formatToastPersianCount(0)).toBe(formatToastPersianCount(-5));
    expect(formatToastPersianCount(Number.NaN)).toBe(formatToastPersianCount(0));
  });

  it('assigns z-index above all side widgets and honors explicit infoTopOffsetPx when no crisis is active', () => {
    const layout = resolveCityToastBannerLayout({
      isMobile: true,
      topOffsetPx: 76,
      infoTopOffsetPx: 66,
      hasCrisisAlert: false,
    });

    expect(layout.crisisZIndex).toBe(CITY_CRISIS_BANNER_Z_INDEX);
    expect(layout.infoZIndex).toBe(CITY_INFO_TOAST_Z_INDEX);
    expect(layout.crisisZIndex).toBeGreaterThan(40);
    expect(layout.infoZIndex).toBeGreaterThan(40);
    expect(layout.infoTopPx).toBe(66);
  });
});
