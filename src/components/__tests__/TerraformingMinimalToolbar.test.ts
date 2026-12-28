import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TerraformingMinimalToolbar } from '../TerraformingMinimalToolbar';
import {
  getAllToolbarItemSpecs,
  resolveMinimalToolbarItemSpec,
} from '../../utils/terraformingMinimalToolbarEngine';

describe('TerraformingMinimalToolbar Component (Phase 45)', () => {
  it('renders all 5 circular buttons with valid Persian accessibility labels and badges', () => {
    const html = renderToString(
      React.createElement(TerraformingMinimalToolbar, {
        activeSculptTool: 'raise',
        currentDayNightStage: 'pink_orange_sunset',
        onSelectSculptTool: () => {},
        onAdvanceDayNight: () => {},
        onBackToGame: () => {},
      }),
    );

    expect(html).toContain('role="toolbar"');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('نوار ابزار شکل‌دهی زمین و اقلیم');
    expect(html).not.toContain('ترافرمینگ');

    // 5 compact badges
    expect(html).toContain('بلندی');
    expect(html).toContain('حفر');
    expect(html).toContain('چشمه');
    expect(html).toContain('غروب');
    expect(html).toContain('بازگشت');

    // Touch safety
    expect(html).toContain('min-h-[44px]');
    expect(html).toContain('min-w-[44px]');
  });

  it('indicates active sculpt tool with aria-pressed and distinct styling', () => {
    const htmlRaise = renderToString(
      React.createElement(TerraformingMinimalToolbar, {
        activeSculptTool: 'raise',
        currentDayNightStage: 'warm_day',
        onSelectSculptTool: () => {},
        onAdvanceDayNight: () => {},
        onBackToGame: () => {},
      }),
    );
    expect(htmlRaise).toContain('aria-pressed="true"');
    expect(htmlRaise).toContain('روز');

    const htmlDig = renderToString(
      React.createElement(TerraformingMinimalToolbar, {
        activeSculptTool: 'dig',
        currentDayNightStage: 'deep_night',
        onSelectSculptTool: () => {},
        onAdvanceDayNight: () => {},
        onBackToGame: () => {},
      }),
    );
    expect(htmlDig).toContain('aria-pressed="true"');
    expect(htmlDig).toContain('شب');
  });

  it('renders the optional drawer toggle pill with aria-expanded when provided', () => {
    const htmlClosed = renderToString(
      React.createElement(TerraformingMinimalToolbar, {
        activeSculptTool: 'spring',
        currentDayNightStage: 'violet_twilight',
        onSelectSculptTool: () => {},
        onAdvanceDayNight: () => {},
        onBackToGame: () => {},
        isDrawerOpen: false,
        onToggleDrawer: () => {},
        drawerToggleLabel: 'اقلیم و زمین‌ساخت: گرگ‌ومیش',
      }),
    );
    expect(htmlClosed).toContain('aria-expanded="false"');
    expect(htmlClosed).toContain('اقلیم و زمین‌ساخت: گرگ‌ومیش');

    const htmlOpen = renderToString(
      React.createElement(TerraformingMinimalToolbar, {
        activeSculptTool: 'spring',
        currentDayNightStage: 'violet_twilight',
        onSelectSculptTool: () => {},
        onAdvanceDayNight: () => {},
        onBackToGame: () => {},
        isDrawerOpen: true,
        onToggleDrawer: () => {},
        drawerToggleLabel: 'اقلیم و زمین‌ساخت: گرگ‌ومیش',
      }),
    );
    expect(htmlOpen).toContain('aria-expanded="true"');
  });

  it('disables transitions when prefersReducedMotion is active', () => {
    const htmlReduced = renderToString(
      React.createElement(TerraformingMinimalToolbar, {
        activeSculptTool: 'raise',
        currentDayNightStage: 'warm_day',
        onSelectSculptTool: () => {},
        onAdvanceDayNight: () => {},
        onBackToGame: () => {},
        prefersReducedMotion: true,
      }),
    );
    expect(htmlReduced).toContain('transition-none');
  });
});
