import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TerraformingZenOverlay } from '../TerraformingZenOverlay';

describe('TerraformingZenOverlay Component (Phase 46)', () => {
  it('renders unobtrusive RTL Zen controls with 44px touch targets and safe-area insets', () => {
    const html = renderToString(
      React.createElement(TerraformingZenOverlay, {
        isOrbitPaused: false,
        prefersReducedMotion: false,
        screenshotStatus: 'idle',
        onExitZen: () => {},
        onToggleOrbitPause: () => {},
        onCaptureScreenshot: () => {},
      }),
    );

    expect(html).toContain('dir="rtl"');
    expect(html).toContain('کنترل‌های لطیف حالت تماشا');
    expect(html).toContain('خروج');
    expect(html).toContain('min-h-[44px]');
    expect(html).toContain('min-w-[44px]');
    expect(html).toContain('env(safe-area-inset-top)');
    expect(html).toContain('env(safe-area-inset-left)');
    expect(html).toContain('aria-pressed="true"');
    expect(html).not.toContain('backdrop-blur');
  });

  it('disables automatic orbit control and transitions when prefersReducedMotion is enabled', () => {
    const html = renderToString(
      React.createElement(TerraformingZenOverlay, {
        isOrbitPaused: false,
        prefersReducedMotion: true,
        screenshotStatus: 'idle',
        onExitZen: () => {},
        onToggleOrbitPause: () => {},
        onCaptureScreenshot: () => {},
      }),
    );

    expect(html).toContain('disabled=""');
    expect(html).toContain('transition-none');
    expect(html).toContain('مدار خودکار دوربین در حالت کاهش حرکت متوقف است');
  });

  it('reflects paused orbit state and captured screenshot feedback cleanly', () => {
    const html = renderToString(
      React.createElement(TerraformingZenOverlay, {
        isOrbitPaused: true,
        prefersReducedMotion: false,
        screenshotStatus: 'captured',
        onExitZen: () => {},
        onToggleOrbitPause: () => {},
        onCaptureScreenshot: () => {},
      }),
    );

    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('ادامه مدار سینمایی دوربین');
    expect(html).toContain('ثبت شد');
  });
});
