import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  applyLivingTerraformingSaveToWorld,
  clearPersistedTerraformingState,
  LIVING_TERRAFORMING_SAVE_SCHEMA_VERSION,
  loadPersistedTerraformingState,
  sanitizeLivingTerraformingSaveData,
  savePersistedTerraformingState,
  serializeLivingTerraformingState,
  TERRAFORMING_STORAGE_PREFIX,
} from '../livingTerraformingSaveEngine';
import { createLivingTerrainGrid, setTerrainHeight } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState } from '../livingWaterFlowEngine';
import {
  createLivingSpringPlacementState,
  plantLivingSpring,
} from '../livingSpringPlacementEngine';
import { gridToWorldCoords } from '../livingTerrainMeshEngine';
import {
  createLivingDayNightPaletteState,
  setDayNightStage,
} from '../livingDayNightPaletteEngine';

describe('livingTerraformingSaveEngine', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalWindow !== undefined) {
      globalThis.window = originalWindow;
    }
  });

  it('serializes and restores terrain heights, springs, day/night stage and system toggles accurately', () => {
    const grid = createLivingTerrainGrid({
      width: 12,
      height: 12,
      cellSize: 1.15,
      minHeight: 0,
      maxHeight: 12,
      initialHeight: 0.5,
    });
    setTerrainHeight(grid, 5, 5, 6.4);
    setTerrainHeight(grid, 6, 5, 3.2);
    setTerrainHeight(grid, 5, 6, 2.1);

    const flow = createLivingWaterFlowState(grid);
    const placementState = createLivingSpringPlacementState(grid);
    const springCoords = gridToWorldCoords(grid, 5, 5);
    const planted = plantLivingSpring(
      grid,
      flow,
      placementState,
      springCoords.worldX,
      springCoords.worldZ,
      { waterRate: 0.75, minimumElevation: 1, minimumRise: 0.1 },
    );
    expect(planted.ok).toBe(true);

    const dayNight = createLivingDayNightPaletteState('deep_night');
    setDayNightStage(dayNight, 'deep_night', { immediate: true, disableAutoCycle: true });
    dayNight.snowStormOverride01 = 1;

    const serialized = serializeLivingTerraformingState({
      grid,
      springs: placementState.springs,
      dayNight,
      systemToggles: { erosion: false, volcanism: true, glacierIcefield: false },
      planetId: 'planet_persia_01',
      seedId: 'magic',
      revision: 4,
    });

    expect(serialized.schemaVersion).toBe(LIVING_TERRAFORMING_SAVE_SCHEMA_VERSION);
    expect(serialized.planetId).toBe('planet_persia_01');
    expect(serialized.gridWidth).toBe(12);
    expect(serialized.gridHeight).toBe(12);
    expect(serialized.heights.length).toBe(144);
    expect(serialized.springs.length).toBe(1);
    expect(serialized.springs[0]).toEqual({ x: 5, z: 5, waterRate: 0.75 });
    expect(serialized.dayNight?.stageId).toBe('deep_night');
    expect(serialized.dayNight?.isSnowyNight).toBe(true);
    expect(serialized.systemToggles?.erosion).toBe(false);
    expect(serialized.revision).toBe(4);

    // Restore into a brand-new world
    const targetGrid = createLivingTerrainGrid({
      width: 12,
      height: 12,
      cellSize: 1.15,
      minHeight: 0,
      maxHeight: 12,
      initialHeight: 0,
    });
    const targetFlow = createLivingWaterFlowState(targetGrid);
    const targetPlacement = createLivingSpringPlacementState(targetGrid);
    const targetDayNight = createLivingDayNightPaletteState('warm_day');

    const ok = applyLivingTerraformingSaveToWorld({
      saveData: serialized,
      grid: targetGrid,
      flow: targetFlow,
      placementState: targetPlacement,
      dayNight: targetDayNight,
    });

    expect(ok).toBe(true);
    expect(targetGrid.heights[5 * 12 + 5]).toBeCloseTo(6.4, 2);
    expect(targetGrid.heights[5 * 12 + 6]).toBeCloseTo(3.2, 2);
    expect(targetPlacement.springs).toHaveLength(1);
    expect(targetPlacement.springs[0].x).toBe(5);
    expect(targetPlacement.springs[0].z).toBe(5);
    expect(targetFlow.sourceRate[5 * 12 + 5]).toBeCloseTo(0.75, 2);
    expect(targetDayNight.palette.stageId).toBe('deep_night');
    expect(targetDayNight.snowStormOverride01).toBe(1);
  });

  it('clamps non-finite, negative, and malformed values safely in sanitizeLivingTerraformingSaveData', () => {
    expect(sanitizeLivingTerraformingSaveData(null)).toBeNull();
    expect(sanitizeLivingTerraformingSaveData('corrupted')).toBeNull();

    const sanitized = sanitizeLivingTerraformingSaveData({
      schemaVersion: 1,
      planetId: '   ',
      gridWidth: Number.NaN,
      gridHeight: 999,
      cellSize: -5,
      heights: [Number.NaN, Number.POSITIVE_INFINITY, -10, 5.5, 999],
      springs: [
        { x: -12, z: 999, waterRate: Number.NaN },
        { x: 4.2, z: 3.8, waterRate: 50 },
      ],
      dayNight: {
        stageId: 'unknown_stage',
        hour: Number.POSITIVE_INFINITY,
        isSnowyNight: 'yes',
      },
      revision: Number.NEGATIVE_INFINITY,
    });

    expect(sanitized).not.toBeNull();
    expect(sanitized!.schemaVersion).toBe(2);
    expect(sanitized!.planetId).toBe('home_planet');
    expect(sanitized!.gridWidth).toBe(24);
    expect(sanitized!.gridHeight).toBe(48);
    expect(sanitized!.cellSize).toBe(0.1);
    expect(sanitized!.heights[0]).toBe(0);
    expect(sanitized!.heights[1]).toBe(0);
    expect(sanitized!.heights[2]).toBe(0);
    expect(sanitized!.heights[3]).toBe(5.5);
    expect(sanitized!.heights[4]).toBe(24);
    expect(sanitized!.heights.every((v) => Number.isFinite(v) && v >= 0 && v <= 24)).toBe(true);
    expect(sanitized!.springs[0]).toEqual({ x: 0, z: 47, waterRate: 0.38 });
    expect(sanitized!.springs[1]).toEqual({ x: 4, z: 4, waterRate: 10 });
    expect(sanitized!.dayNight?.stageId).toBe('pink_orange_sunset');
    expect(sanitized!.dayNight?.hour).toBe(17.75);
    expect(sanitized!.dayNight?.isSnowyNight).toBe(false);
    expect(sanitized!.revision).toBe(1);
  });

  it('persists, loads, and clears terraforming state offline in localStorage per planetId', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, minHeight: 0, maxHeight: 12 });
    setTerrainHeight(grid, 2, 3, 4.75);
    const save = serializeLivingTerraformingState({
      grid,
      planetId: 'home_planet',
      seedId: 'science',
      revision: 2,
    });

    expect(savePersistedTerraformingState(save)).toBe(true);
    expect(window.localStorage.getItem(`${TERRAFORMING_STORAGE_PREFIX}_home_planet`)).toBeTruthy();

    const loaded = loadPersistedTerraformingState('home_planet');
    expect(loaded).not.toBeNull();
    expect(loaded!.schemaVersion).toBe(2);
    expect(loaded!.heights[3 * 8 + 2]).toBeCloseTo(4.75, 2);
    expect(loaded!.revision).toBe(2);

    // Other planet remains isolated
    expect(loadPersistedTerraformingState('other_planet')).toBeNull();

    expect(clearPersistedTerraformingState('home_planet')).toBe(true);
    expect(loadPersistedTerraformingState('home_planet')).toBeNull();
  });

  it('replaces previous springs cleanly without leaving stale water sources on restore', () => {
    const grid = createLivingTerrainGrid({ width: 10, height: 10, minHeight: 0, maxHeight: 12 });
    setTerrainHeight(grid, 2, 2, 5);
    setTerrainHeight(grid, 7, 7, 6);

    const flow = createLivingWaterFlowState(grid);
    const placement = createLivingSpringPlacementState(grid);
    const c1 = gridToWorldCoords(grid, 2, 2);
    plantLivingSpring(grid, flow, placement, c1.worldX, c1.worldZ, {
      waterRate: 0.6,
      minimumElevation: 1,
      minimumRise: 0.1,
    });
    expect(flow.sourceRate[2 * 10 + 2]).toBeCloseTo(0.6, 2);

    const incoming = sanitizeLivingTerraformingSaveData({
      schemaVersion: 2,
      planetId: 'home_planet',
      gridWidth: 10,
      gridHeight: 10,
      cellSize: 1,
      heights: Array.from(grid.heights),
      springs: [{ x: 7, z: 7, waterRate: 0.9 }],
      revision: 3,
    })!;

    applyLivingTerraformingSaveToWorld({
      saveData: incoming,
      grid,
      flow,
      placementState: placement,
    });

    expect(flow.sourceRate[2 * 10 + 2]).toBe(0);
    expect(flow.sourceRate[7 * 10 + 7]).toBeCloseTo(0.9, 2);
    expect(placement.springs).toHaveLength(1);
    expect(placement.springs[0]).toMatchObject({ x: 7, z: 7, waterRate: 0.9 });
  });

  it('never emits undefined property values in serialized or sanitized save data (Firestore setDoc safe)', () => {
    const assertNoUndefinedDeep = (value: unknown, path = 'root'): void => {
      expect(value, `unexpected undefined at ${path}`).not.toBeUndefined();
      if (Array.isArray(value)) {
        value.forEach((item, idx) => assertNoUndefinedDeep(item, `${path}[${idx}]`));
      } else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
          assertNoUndefinedDeep(v, `${path}.${k}`);
        }
      }
    };

    const grid = createLivingTerrainGrid({ width: 8, height: 8, minHeight: 0, maxHeight: 12 });
    const serialized = serializeLivingTerraformingState({
      grid,
      planetId: 'home_planet',
    });
    expect('seedId' in serialized).toBe(false);
    expect('dayNight' in serialized).toBe(false);
    expect('systemToggles' in serialized).toBe(false);
    assertNoUndefinedDeep(serialized, 'serialized');

    const sanitized = sanitizeLivingTerraformingSaveData({
      ...serialized,
      seedId: undefined,
      dayNight: undefined,
      systemToggles: undefined,
    });
    expect(sanitized).not.toBeNull();
    expect('seedId' in sanitized!).toBe(false);
    expect('dayNight' in sanitized!).toBe(false);
    expect('systemToggles' in sanitized!).toBe(false);
    assertNoUndefinedDeep(sanitized, 'sanitized');
  });
});
