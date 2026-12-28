import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  HeroTraining3DViewport,
  type HeroTraining3DViewportProps,
} from '../HeroTraining3DViewport';
import { resolveHeroTrainingViewportSpec } from '../../utils/heroTrainingViewportEngine';

describe('HeroTraining3DViewport — Phase 12B component & graceful SSR fallback', () => {
  it('exports HeroTraining3DViewport component cleanly', () => {
    expect(typeof HeroTraining3DViewport).toBe('function');
  });

  it('renders a deterministic fallback card in Node/SSR environment without throwing', () => {
    const props: HeroTraining3DViewportProps = {
      raceId: 'race_12',
      heroName: 'شوالیه آریا',
      activeAnimation: 'strike',
      animationTriggerKey: 1,
      className: 'custom-viewport-class',
    };

    const html = renderToString(React.createElement(HeroTraining3DViewport, props));
    expect(typeof html).toBe('string');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('custom-viewport-class');
    expect(html).toContain('پیش‌نمایش قهرمان شوالیه آریا');
    expect(html).toContain('شوالیه آریا');
    expect(html).toContain('race_12');
    expect(html).toContain('winged');
  });

  it('safely handles empty/missing heroName and default animation props', () => {
    const html = renderToString(
      React.createElement(HeroTraining3DViewport, {
        raceId: 'race_99',
      }),
    );

    expect(typeof html).toBe('string');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('race_99');
    expect(html).toContain('قهرمان تمرینی');
  });

  it('matches race visual spec attributes between the pure engine and viewport fallback', () => {
    for (const testRace of ['race_1', 'race_25', 'race_50', 'race_100']) {
      const spec = resolveHeroTrainingViewportSpec(testRace);
      const html = renderToString(
        React.createElement(HeroTraining3DViewport, {
          raceId: testRace,
          heroName: `قهرمان_${testRace}`,
        }),
      );

      expect(html).toContain(testRace);
      expect(html).toContain(spec.archetype);
      expect(spec.maxFps).toBeLessThanOrEqual(30);
      expect(spec.maxDpr).toBeLessThanOrEqual(1.25);
      expect(spec.powerPreference).toBe('low-power');
    }
  });
});
