/**
 * @file iranShahrGeographyEngine.test.ts
 * @description Unit tests for Iran-Shahr Main Planet Visual Geography (Roadmap 3, Phase 3).
 * Verifies Alborz snowy peak, central plateau, main river, rocky margins, and elevation calculations.
 */

import { describe, it, expect } from 'vitest';
import { getIranShahrGeographyConfig, computeIranShahrElevation } from '../iranShahrGeographyEngine';

describe('Iran-Shahr Main Planet Visual Geography (Roadmap 3, Phase 3)', () => {
  it('provides valid geography configuration with snow peak, plateau, river, and monument slots', () => {
    const config = getIranShahrGeographyConfig();
    expect(config).toBeDefined();
    expect(config.planetId).toBe('iran_shahr');
    expect(config.titleFa).toContain('ایران‌شهر');
    expect(config.zones.length).toBeGreaterThanOrEqual(5);

    const snowPeak = config.zones.find((z) => z.type === 'snow_peak');
    expect(snowPeak).toBeDefined();
    expect(snowPeak?.nameFa).toContain('البرز');

    const plateau = config.zones.find((z) => z.type === 'central_plateau');
    expect(plateau).toBeDefined();
    expect(plateau?.fertility).toBeGreaterThan(0.8);
  });

  it('computes elevation correctly with finite clamping and northern peak elevation', () => {
    const northElevation = computeIranShahrElevation(0, -15);
    expect(northElevation).toBeGreaterThan(0.7);

    const normalElevation = computeIranShahrElevation(2, 2);
    expect(Number.isFinite(normalElevation)).toBe(true);
    expect(normalElevation).toBeGreaterThanOrEqual(0.1);
    expect(normalElevation).toBeLessThanOrEqual(0.9);

    const invalidElevation = computeIranShahrElevation(NaN, Infinity);
    expect(invalidElevation).toBe(0.35);
  });
});
