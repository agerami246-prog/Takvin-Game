import { describe, expect, it } from 'vitest';
import { createLivingTerrainGrid, setTerrainHeight } from '../livingTerrainGridEngine';
import { compressLivingTerrainGrid } from '../livingTerrainStorageEngine';
import { createLivingWaterFlowState, stepLivingWaterFlow } from '../livingWaterFlowEngine';
import {
  createLivingSpringPlacementState,
  plantLivingSpring,
  removeLivingSpring,
} from '../livingSpringPlacementEngine';

function createSpringTestGrid() {
  const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 0 });
  setTerrainHeight(grid, 3, 3, 6);
  setTerrainHeight(grid, 5, 5, 5);
  return grid;
}

describe('livingSpringPlacementEngine (Phase 15)', () => {
  it('plants only on elevated cells and feeds the spring rate into the water flow', () => {
    const grid = createSpringTestGrid();
    const flow = createLivingWaterFlowState(grid);
    const state = createLivingSpringPlacementState(grid);

    const result = plantLivingSpring(grid, flow, state, -0.5, -0.5, { waterRate: 2 });

    expect(result.ok).toBe(true);
    expect(result.spring).toMatchObject({ id: 1, x: 3, z: 3, waterRate: 2 });
    expect(flow.sourceMask[3 * grid.width + 3]).toBe(1);
    expect(stepLivingWaterFlow(grid, flow, 0.1)).toBe(true);
    expect(flow.waterDepth[3 * grid.width + 3]).toBeCloseTo(0.2, 5);
  });

  it('rejects low, out-of-bounds, duplicate, and non-finite placements without NaN', () => {
    const grid = createSpringTestGrid();
    const flow = createLivingWaterFlowState(grid);
    const state = createLivingSpringPlacementState(grid);

    expect(plantLivingSpring(grid, flow, state, -1.5, -1.5).reason).toBe('not-elevated');
    expect(plantLivingSpring(grid, flow, state, 100, 100).reason).toBe('outside-grid');
    expect(plantLivingSpring(grid, flow, state, Number.NaN, 0).reason).toBe('outside-grid');
    expect(plantLivingSpring(grid, flow, state, -0.5, -0.5).ok).toBe(true);
    expect(plantLivingSpring(grid, flow, state, -0.5, -0.5).reason).toBe('already-planted');
    expect(plantLivingSpring(grid, flow, state, -0.5, -0.5, { waterRate: Number.NaN }).reason)
      .toBe('invalid-water-rate');
    expect(Array.from(flow.sourceRate).every(Number.isFinite)).toBe(true);
  });

  it('removes a spring source, enforces capacity, and leaves schema-v2 terrain saves unchanged', () => {
    const grid = createSpringTestGrid();
    const flow = createLivingWaterFlowState(grid);
    const state = createLivingSpringPlacementState(grid, 1);
    const first = plantLivingSpring(grid, flow, state, -0.5, -0.5);

    expect(first.ok).toBe(true);
    expect(plantLivingSpring(grid, flow, state, 1.5, 1.5).reason).toBe('capacity-reached');
    expect(removeLivingSpring(flow, state, first.spring!.id)).toBe(true);
    expect(flow.sourceMask[3 * grid.width + 3]).toBe(0);
    expect(removeLivingSpring(flow, state, first.spring!.id)).toBe(false);
    expect(compressLivingTerrainGrid(grid).schemaVersion).toBe(2);
    expect(state.schemaVersion).toBe(2);
  });
});