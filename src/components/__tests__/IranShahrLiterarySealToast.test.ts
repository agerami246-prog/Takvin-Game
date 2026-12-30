import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { IranShahrLiterarySealToast } from '../IranShahrLiterarySealToast';
import { createLiterarySealPayload } from '../../utils/iranShahrLiterarySealEngine';

describe('IranShahrLiterarySealToast Component (Roadmap 3, Phase 6)', () => {
  it('هنگام غیرفعال بودن سیاره ایران‌شهر یا نبود امضا هیچ خروجی رندر نمی‌کند', () => {
    const seal = createLiterarySealPayload({
      trigger: 'victory',
      contextLabel: 'فتح نیشابور',
    });

    const inactiveHtml = renderToString(
      React.createElement(IranShahrLiterarySealToast, {
        seal,
        isIranShahrActive: false,
        onDismiss: () => {},
      }),
    );
    expect(inactiveHtml).toBe('');

    const emptySealHtml = renderToString(
      React.createElement(IranShahrLiterarySealToast, {
        seal: null,
        isIranShahrActive: true,
        onDismiss: () => {},
      }),
    );
    expect(emptySealHtml).toBe('');
  });

  it('با فعال بودن ایران‌شهر، کارت RTL و دکمه بستن ۴۴ پیکسل و حاشیه امن را رندر می‌کند', () => {
    const seal = createLiterarySealPayload({
      trigger: 'milestone_build',
      contextLabel: 'احداث تخت جمشید',
      prefersReducedMotion: false,
    });

    const html = renderToString(
      React.createElement(IranShahrLiterarySealToast, {
        seal,
        isIranShahrActive: true,
        onDismiss: () => {},
      }),
    );

    expect(html).toContain('dir="rtl"');
    expect(html).toContain('امضای ادبی ایران‌شهر');
    expect(html).toContain('احداث تخت جمشید');
    expect(html).toContain(seal.couplet.misra1);
    expect(html).toContain(seal.couplet.misra2);
    expect(html).toContain('min-h-[44px]');
    expect(html).toContain('min-w-[44px]');
    expect(html).toContain('env(safe-area-inset-top');
    expect(html).toContain('transition-all');
  });

  it('در حالت prefersReducedMotion کلاس انیمیشن و ترنزیشن را حذف می‌کند', () => {
    const seal = createLiterarySealPayload({
      trigger: 'major_decision',
      contextLabel: 'فرمان تالار شورا',
      prefersReducedMotion: true,
    });

    const html = renderToString(
      React.createElement(IranShahrLiterarySealToast, {
        seal,
        isIranShahrActive: true,
        onDismiss: () => {},
      }),
    );

    expect(html).toContain('فرمان تالار شورا');
    expect(html).not.toContain('transition-all');
  });
});
