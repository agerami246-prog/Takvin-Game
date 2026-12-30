import { describe, expect, it } from 'vitest';
import {
  TERRAFORMING_TOOL_THEMES,
  TERRAFORMING_TOOL_THEME_SCHEMA_VERSION,
  TerraformingToolId,
  resolveTerraformingToolTheme,
  stepBrushColorTransition,
} from '../terraformingToolThemeEngine';

describe('terraformingToolThemeEngine (Phase 8 Smart Tool-Based Luminous Brush Ring Color Switching)', () => {
  it('preserves schemaVersion 2 and defines distinct luminous themes for all 4 core tools', () => {
    expect(TERRAFORMING_TOOL_THEME_SCHEMA_VERSION).toBe(2);

    const toolIds: TerraformingToolId[] = ['raise', 'dig', 'spring', 'flatten'];
    const primaryHexSet = new Set<string>();
    const haloHexSet = new Set<string>();

    for (const id of toolIds) {
      const theme = TERRAFORMING_TOOL_THEMES[id];
      expect(theme.id).toBe(id);
      expect(theme.labelFa.length).toBeGreaterThan(2);
      expect(theme.shortHintFa.length).toBeGreaterThan(5);
      expect(theme.primaryHex).toMatch(/^#[0-9A-F]{6}$/);
      expect(theme.haloHex).toMatch(/^#[0-9A-F]{6}$/);

      for (const ch of theme.primaryRgb) {
        expect(Number.isFinite(ch)).toBe(true);
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(1);
      }
      for (const ch of theme.haloRgb) {
        expect(Number.isFinite(ch)).toBe(true);
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(1);
      }

      expect(theme.defaultRadius).toBeGreaterThan(0);
      expect(theme.pulseSpeed).toBeGreaterThan(0);

      primaryHexSet.add(theme.primaryHex);
      haloHexSet.add(theme.haloHex);
    }

    expect(primaryHexSet.size).toBe(4);
    expect(haloHexSet.size).toBe(4);

    // Exact tool palettes per Phase 8 spec:
    expect(TERRAFORMING_TOOL_THEMES.raise.primaryHex).toBe('#FBBF24'); // warm gold
    expect(TERRAFORMING_TOOL_THEMES.raise.haloHex).toBe('#F59E0B');
    expect(TERRAFORMING_TOOL_THEMES.dig.primaryHex).toBe('#38BDF8'); // blue/cyan
    expect(TERRAFORMING_TOOL_THEMES.dig.haloHex).toBe('#0284C7');
    expect(TERRAFORMING_TOOL_THEMES.spring.primaryHex).toBe('#34D399'); // emerald green
    expect(TERRAFORMING_TOOL_THEMES.spring.haloHex).toBe('#10B981');
    expect(TERRAFORMING_TOOL_THEMES.flatten.primaryHex).toBe('#F8FAFC'); // pearl white
    expect(TERRAFORMING_TOOL_THEMES.flatten.haloHex).toBe('#CBD5E1');
  });

  it('resolves valid tool IDs (including case/whitespace variations) and falls back deterministically to raise on unknown/null/empty input', () => {
    expect(resolveTerraformingToolTheme('raise').id).toBe('raise');
    expect(resolveTerraformingToolTheme('dig').id).toBe('dig');
    expect(resolveTerraformingToolTheme('spring').id).toBe('spring');
    expect(resolveTerraformingToolTheme('flatten').id).toBe('flatten');
    expect(resolveTerraformingToolTheme('  SPRING  ').id).toBe('spring');

    expect(resolveTerraformingToolTheme(undefined).id).toBe('raise');
    expect(resolveTerraformingToolTheme(null).id).toBe('raise');
    expect(resolveTerraformingToolTheme('').id).toBe('raise');
    expect(resolveTerraformingToolTheme('unknown-tool').id).toBe('raise');
  });

  it('mutates currentRgb in-place toward targetRgb and converges cleanly across frames', () => {
    const current: [number, number, number] = [
      ...TERRAFORMING_TOOL_THEMES.raise.primaryRgb,
    ];
    const target = TERRAFORMING_TOOL_THEMES.dig.primaryRgb;

    const initialDistance =
      Math.abs(current[0] - target[0]) +
      Math.abs(current[1] - target[1]) +
      Math.abs(current[2] - target[2]);
    expect(initialDistance).toBeGreaterThan(0.5);

    stepBrushColorTransition({
      currentRgb: current,
      targetRgb: target,
      deltaSec: 0.016,
      blendSpeed: 14,
    });

    const afterOneFrameDistance =
      Math.abs(current[0] - target[0]) +
      Math.abs(current[1] - target[1]) +
      Math.abs(current[2] - target[2]);
    expect(afterOneFrameDistance).toBeLessThan(initialDistance);
    expect(afterOneFrameDistance).toBeGreaterThan(0);

    // Run ~60 frames at 60 FPS -> should converge accurately to target
    for (let i = 0; i < 60; i++) {
      stepBrushColorTransition({
        currentRgb: current,
        targetRgb: target,
        deltaSec: 0.016,
        blendSpeed: 14,
      });
    }

    expect(current[0]).toBeCloseTo(target[0], 4);
    expect(current[1]).toBeCloseTo(target[1], 4);
    expect(current[2]).toBeCloseTo(target[2], 4);
  });

  it('safely guards NaN, Infinity, negative deltaSec, and out-of-range RGB values in stepBrushColorTransition', () => {
    const current: [number, number, number] = [0.2, 0.5, 0.8];
    const target: readonly [number, number, number] = [0.9, 0.1, 0.4];

    stepBrushColorTransition({
      currentRgb: current,
      targetRgb: target,
      deltaSec: -0.5,
    });
    expect(current).toEqual([0.2, 0.5, 0.8]);

    stepBrushColorTransition({
      currentRgb: current,
      targetRgb: target,
      deltaSec: Number.NaN,
      blendSpeed: Number.POSITIVE_INFINITY,
    });
    expect(current).toEqual([0.2, 0.5, 0.8]);

    const corruptedCurrent: [number, number, number] = [Number.NaN, -5, 99];
    stepBrushColorTransition({
      currentRgb: corruptedCurrent,
      targetRgb: [0.5, 0.6, 0.7],
      deltaSec: 0.05,
    });
    for (const ch of corruptedCurrent) {
      expect(Number.isFinite(ch)).toBe(true);
      expect(ch).toBeGreaterThanOrEqual(0);
      expect(ch).toBeLessThanOrEqual(1);
    }
  });
});
