import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TERRAIN_GRID_SIZE,
  MAX_TERRAIN_GRID_SIZE,
  MIN_TERRAIN_GRID_SIZE,
  TERRAIN_SOIL_TYPE,
  getTerrainHeight,
  summarizeTerrainGrid,
} from '../livingTerrainGridEngine';
import {
  LIVING_TERRAIN_PRESETS,
  TerrainPresetId,
  findOptimalSpringAnchor,
  generateLivingTerrainPreset,
} from '../livingTerrainPresetEngine';

describe('livingTerrainPresetEngine (Phase 2)', () => {
  it('exposes the 3 localized Persian terrain preset specifications', () => {
    expect(LIVING_TERRAIN_PRESETS).toHaveLength(3);
    const ids = LIVING_TERRAIN_PRESETS.map((p) => p.id);
    expect(ids).toEqual(['terraced_plateau', 'arid_island', 'central_valley']);
    for (const preset of LIVING_TERRAIN_PRESETS) {
      expect(preset.titleFa.length).toBeGreaterThan(2);
      expect(preset.descriptionFa.length).toBeGreaterThan(10);
      expect(Number.isFinite(preset.defaultSeaLevel)).toBe(true);
      expect(preset.terraceSteps).toBeGreaterThanOrEqual(3);
    }
  });

  it('is strictly deterministic for identical presetId and seed', () => {
    const presetIds: TerrainPresetId[] = ['terraced_plateau', 'arid_island', 'central_valley'];

    for (const presetId of presetIds) {
      const first = generateLivingTerrainPreset({ presetId, width: 24, height: 24, seed: 4042 });
      const second = generateLivingTerrainPreset({ presetId, width: 24, height: 24, seed: 4042 });

      expect(Array.from(first.heights)).toEqual(Array.from(second.heights));
      expect(Array.from(first.slopes)).toEqual(Array.from(second.slopes));
      expect(Array.from(first.soilTypes)).toEqual(Array.from(second.soilTypes));
    }
  });

  it('produces distinct elevation profiles, stepped ROCK cliff slopes, and coastal SAND across all 3 presets', () => {
    const plateau = generateLivingTerrainPreset({ presetId: 'terraced_plateau', seed: 77 });
    const island = generateLivingTerrainPreset({ presetId: 'arid_island', seed: 77 });
    const valley = generateLivingTerrainPreset({ presetId: 'central_valley', seed: 77 });

    const plateauSummary = summarizeTerrainGrid(plateau);
    const islandSummary = summarizeTerrainGrid(island);
    const valleySummary = summarizeTerrainGrid(valley);

    // Every preset must contain stepped cliff ROCK slopes for waterfalls
    expect(plateauSummary.rockRatio01).toBeGreaterThan(0.05);
    expect(islandSummary.rockRatio01).toBeGreaterThan(0.05);
    expect(valleySummary.rockRatio01).toBeGreaterThan(0.05);

    // Elevation profiles must differ meaningfully across the 3 templates
    const cx = Math.floor(DEFAULT_TERRAIN_GRID_SIZE / 2);
    const cz = Math.floor(DEFAULT_TERRAIN_GRID_SIZE / 2);
    const plateauCenterH = getTerrainHeight(plateau, cx, cz);
    const islandCenterH = getTerrainHeight(island, cx, cz);
    const valleyCenterH = getTerrainHeight(valley, cx, cz);

    // Central valley has a sunken center basin compared to terraced plateau and arid island
    expect(valleyCenterH).toBeLessThan(0);
    expect(plateauCenterH).toBeGreaterThan(valleyCenterH + 4);
    expect(islandCenterH).toBeGreaterThan(valleyCenterH + 4);
    expect(plateauSummary.avgHeight).not.toBeCloseTo(valleySummary.avgHeight, 2);

    // Verify coastal SAND classification exists on low boundary cells
    for (const grid of [plateau, island, valley]) {
      let sandCount = 0;
      for (let i = 0; i < grid.soilTypes.length; i += 1) {
        if (grid.soilTypes[i] === TERRAIN_SOIL_TYPE.SAND) {
          sandCount += 1;
        }
      }
      expect(sandCount).toBeGreaterThan(0);
    }
  });

  it('safely handles invalid/NaN seed and out-of-range dimensions without throwing or producing NaN', () => {
    const nanSeedGrid = generateLivingTerrainPreset({
      presetId: 'terraced_plateau',
      width: -10,
      height: 999,
      cellSize: NaN,
      seed: Number.NaN,
    });

    expect(nanSeedGrid.width).toBe(MIN_TERRAIN_GRID_SIZE);
    expect(nanSeedGrid.height).toBe(MAX_TERRAIN_GRID_SIZE);
    expect(nanSeedGrid.cellSize).toBe(1);

    for (let i = 0; i < nanSeedGrid.heights.length; i += 1) {
      expect(Number.isFinite(nanSeedGrid.heights[i])).toBe(true);
      expect(Number.isFinite(nanSeedGrid.slopes[i])).toBe(true);
    }

    const fallbackDefaultSeedGrid = generateLivingTerrainPreset({
      presetId: 'terraced_plateau',
      width: MIN_TERRAIN_GRID_SIZE,
      height: MAX_TERRAIN_GRID_SIZE,
    });
    expect(Array.from(nanSeedGrid.heights)).toEqual(Array.from(fallbackDefaultSeedGrid.heights));
  });

  it('locates a valid, elevated interior terrace cell via findOptimalSpringAnchor', () => {
    for (const preset of LIVING_TERRAIN_PRESETS) {
      const grid = generateLivingTerrainPreset({
        presetId: preset.id,
        width: 32,
        height: 32,
        seed: 2026,
      });
      const summary = summarizeTerrainGrid(grid);
      const anchor = findOptimalSpringAnchor(grid);

      expect(Number.isInteger(anchor.x)).toBe(true);
      expect(Number.isInteger(anchor.z)).toBe(true);
      expect(anchor.x).toBeGreaterThanOrEqual(2);
      expect(anchor.x).toBeLessThanOrEqual(grid.width - 3);
      expect(anchor.z).toBeGreaterThanOrEqual(2);
      expect(anchor.z).toBeLessThanOrEqual(grid.height - 3);
      expect(Number.isFinite(anchor.height)).toBe(true);
      expect(anchor.height).toBeGreaterThan(summary.avgHeight);
      expect(anchor.height).toBeCloseTo(getTerrainHeight(grid, anchor.x, anchor.z), 5);
    }
  });
});
