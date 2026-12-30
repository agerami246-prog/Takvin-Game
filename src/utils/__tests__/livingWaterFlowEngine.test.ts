import { describe, expect, it } from 'vitest';
import { createLivingTerrainGrid, setTerrainHeight } from '../livingTerrainGridEngine';
import {
  clearLivingWaterSource,
  createLivingWaterFlowState,
  getLivingWaterSpilloverHeight,
  isLivingWaterSpilling,
  setLivingWaterDepth,
  setLivingWaterSource,
  stepLivingWaterFlow,
} from '../livingWaterFlowEngine';
import { compressLivingTerrainGrid } from '../livingTerrainStorageEngine';

function createTestGrid() {
  const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 0 });
  setTerrainHeight(grid, 3, 3, 6);
  return grid;
}

function sumWater(values: Float32Array): number {
  let total = 0;
  for (let index = 0; index < values.length; index += 1) total += values[index];
  return total;
}

describe('livingWaterFlowEngine (Phase 14)', () => {
  it('deterministically distributes water from a high cell only to lower cardinal neighbors', () => {
    const gridA = createTestGrid();
    const gridB = createTestGrid();
    const flowA = createLivingWaterFlowState(gridA);
    const flowB = createLivingWaterFlowState(gridB);
    const renderWaterBuffer = flowA.waterDepth;
    setLivingWaterDepth(flowA, 3, 3, 8);
    setLivingWaterDepth(flowB, 3, 3, 8);

    expect(stepLivingWaterFlow(gridA, flowA, 1 / 30)).toBe(true);
    expect(stepLivingWaterFlow(gridB, flowB, 1 / 30)).toBe(true);
    expect(flowA.waterDepth).toBe(renderWaterBuffer);
    expect(Array.from(flowA.waterDepth)).toEqual(Array.from(flowB.waterDepth));
    expect(flowA.flowAmount[3 * gridA.width + 3]).toBeGreaterThan(0);
    expect(flowA.waterDepth[3 * gridA.width + 3]).toBeLessThan(8);

    const lowerNeighbors = [
      3 * gridA.width + 2,
      3 * gridA.width + 4,
      2 * gridA.width + 3,
      4 * gridA.width + 3,
    ];
    for (const index of lowerNeighbors) expect(flowA.waterDepth[index]).toBeGreaterThan(0);
    expect(flowA.waterDepth[2 * gridA.width + 2]).toBe(0);
    expect(flowA.waterDepth[3 * gridA.width + 3]).toBeCloseTo(8 - flowA.flowAmount[3 * gridA.width + 3], 5);
    expect(sumWater(flowA.waterDepth)).toBeCloseTo(8, 5);
  });

  it('supports a deterministic spring source and removes it without touching saved terrain data', () => {
    const grid = createTestGrid();
    const originalHeights = Array.from(grid.heights);
    const flow = createLivingWaterFlowState(grid);

    expect(setLivingWaterSource(flow, 3, 3, 2)).toBe(true);
    expect(stepLivingWaterFlow(grid, flow, 0.1)).toBe(true);
    expect(flow.waterDepth[3 * grid.width + 3]).toBeCloseTo(0.2, 5);
    expect(clearLivingWaterSource(flow, 3, 3)).toBe(true);
    expect(stepLivingWaterFlow(grid, flow, 0.1)).toBe(true);
    expect(flow.waterDepth[3 * grid.width + 3]).toBeLessThan(0.2);
    expect(Array.from(grid.heights)).toEqual(originalHeights);
  });

  it('rejects invalid coordinates and time steps without introducing NaN', () => {
    const grid = createTestGrid();
    const flow = createLivingWaterFlowState(grid);

    expect(setLivingWaterDepth(flow, -1, 3, 5)).toBe(false);
    expect(setLivingWaterDepth(flow, 3, 3, Number.NaN)).toBe(false);
    expect(setLivingWaterSource(flow, 3, 3, Number.POSITIVE_INFINITY)).toBe(false);
    expect(stepLivingWaterFlow(grid, flow, Number.NaN)).toBe(false);
    expect(stepLivingWaterFlow(grid, flow, 0)).toBe(false);
    expect(Array.from(flow.waterDepth).every(Number.isFinite)).toBe(true);
  });
});

describe('livingWaterFlowEngine (Phase 16 basin spillover)', () => {
  function createBasinGrid() {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 0 });
    for (let z = 2; z <= 4; z += 1) {
      for (let x = 2; x <= 4; x += 1) {
        if ((x === 3 && z === 3) || (x === 3 && z === 2)) continue;
        setTerrainHeight(grid, x, z, 5);
      }
    }
    setTerrainHeight(grid, 3, 2, 2);
    return grid;
  }

  it('fills a closed basin gradually up to its deterministic spillover elevation', () => {
    const grid = createBasinGrid();
    const flow = createLivingWaterFlowState(grid);
    const basinIndex = 3 * grid.width + 3;
    setLivingWaterSource(flow, 3, 3, 2);

    expect(getLivingWaterSpilloverHeight(flow, 3, 3)).toBe(2);
    for (let tick = 0; tick < 4; tick += 1) {
      expect(stepLivingWaterFlow(grid, flow, 0.25, { flowRate: 100 })).toBe(true);
    }
    expect(flow.waterDepth[basinIndex]).toBeCloseTo(2, 5);
    expect(isLivingWaterSpilling(flow, 3, 3)).toBe(false);

    expect(stepLivingWaterFlow(grid, flow, 0.25, { flowRate: 100 })).toBe(true);
    expect(flow.waterDepth[basinIndex]).toBeGreaterThan(2);
  });

  it('detects spillover across the saddle and carries water to the downstream cell', () => {
    const grid = createBasinGrid();
    const flow = createLivingWaterFlowState(grid);
    setLivingWaterSource(flow, 3, 3, 2);
    const sillIndex = 2 * grid.width + 3;
    const downstreamIndex = grid.width + 3;
    let observedSpilloverAmount = 0;
    let observedDownstreamWater = false;

    for (let tick = 0; tick < 12; tick += 1) {
      expect(stepLivingWaterFlow(grid, flow, 0.25, { flowRate: 100 })).toBe(true);
      observedSpilloverAmount += flow.spilloverAmount[sillIndex];
      observedDownstreamWater ||= flow.waterDepth[downstreamIndex] > 0;
    }

    expect(observedSpilloverAmount).toBeGreaterThan(0);
    expect(observedDownstreamWater).toBe(true);
    expect(Array.from(flow.waterDepth).every(Number.isFinite)).toBe(true);
    expect(compressLivingTerrainGrid(grid).schemaVersion).toBe(2);
  });

  it('recomputes the spillover threshold after terrain edits without replacing render buffers', () => {
    const grid = createBasinGrid();
    const flow = createLivingWaterFlowState(grid);
    const renderBuffer = flow.waterDepth;

    setTerrainHeight(grid, 3, 2, 4);
    expect(stepLivingWaterFlow(grid, flow, 0.1)).toBe(true);

    expect(getLivingWaterSpilloverHeight(flow, 3, 3)).toBe(4);
    expect(flow.waterDepth).toBe(renderBuffer);
    expect(flow.waterDepth.every(Number.isFinite)).toBe(true);
  });
});

describe('livingWaterFlowEngine (Phase 17 waterfall crowns)', () => {
  it('records exact crown and downstream cell coordinates using stable buffers', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 8 });
    setTerrainHeight(grid, 3, 3, 10);
    setTerrainHeight(grid, 2, 3, 7);
    setTerrainHeight(grid, 4, 3, 10);
    setTerrainHeight(grid, 3, 2, 10);
    setTerrainHeight(grid, 3, 4, 10);
    const flow = createLivingWaterFlowState(grid);
    const crownBuffer = flow.waterfallCrownX;
    setLivingWaterDepth(flow, 3, 3, 2);

    expect(stepLivingWaterFlow(grid, flow, 1 / 30)).toBe(true);

    expect(flow.waterfallCrownCount).toBe(1);
    expect(flow.waterfallCrownX[0]).toBe(3);
    expect(flow.waterfallCrownZ[0]).toBe(3);
    expect(flow.waterfallLowerCellX[0]).toBe(2);
    expect(flow.waterfallLowerCellZ[0]).toBe(3);
    expect(flow.waterfallCrownX).toBe(crownBuffer);
    expect(compressLivingTerrainGrid(grid).schemaVersion).toBe(2);
  });

  it('uses an inclusive configurable height-drop threshold', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 10 });
    setTerrainHeight(grid, 3, 3, 12);
    setTerrainHeight(grid, 2, 3, 10);
    setTerrainHeight(grid, 4, 3, 12);
    setTerrainHeight(grid, 3, 2, 12);
    setTerrainHeight(grid, 3, 4, 12);
    const flow = createLivingWaterFlowState(grid);
    setLivingWaterDepth(flow, 3, 3, 2);

    expect(stepLivingWaterFlow(grid, flow, 1 / 30, { waterfallHeightDropThreshold: 2 })).toBe(true);
    expect(flow.waterfallCrownCount).toBe(1);

    const belowThresholdFlow = createLivingWaterFlowState(grid);
    setLivingWaterDepth(belowThresholdFlow, 3, 3, 2);
    expect(stepLivingWaterFlow(grid, belowThresholdFlow, 1 / 30, {
      waterfallHeightDropThreshold: 2.01,
    })).toBe(true);
    expect(belowThresholdFlow.waterfallCrownCount).toBe(0);
  });

  it('does not classify gently sloped wet cells as waterfall crowns', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 2 });
    setTerrainHeight(grid, 3, 3, 2.75);
    const flow = createLivingWaterFlowState(grid);
    setLivingWaterDepth(flow, 3, 3, 1);

    expect(stepLivingWaterFlow(grid, flow, 1 / 30)).toBe(true);
    expect(flow.waterfallCrownCount).toBe(0);
  });
});

describe('livingWaterFlowEngine (ground-level waterfall landing)', () => {
  it('keeps sustained spring flow concentrated through one bermed cliff outlet', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 0 });
    for (let z = 2; z <= 5; z += 1) {
      for (let x = 2; x <= 5; x += 1) setTerrainHeight(grid, x, z, 6);
    }
    setTerrainHeight(grid, 4, 3, 6.8);
    setTerrainHeight(grid, 5, 2, 6.8);
    setTerrainHeight(grid, 5, 4, 6.8);
    const flow = createLivingWaterFlowState(grid);
    setLivingWaterDepth(flow, 5, 3, 0.08);
    setLivingWaterSource(flow, 5, 3, 0.45);

    for (let tick = 0; tick < 120; tick += 1) {
      expect(stepLivingWaterFlow(grid, flow, 0.1)).toBe(true);
    }

    const lipIndex = 3 * grid.width + 5;
    const landingIndex = 3 * grid.width + 6;
    const sideIndex = 2 * grid.width + 5;
    expect(flow.waterfallCrownCount).toBe(1);
    expect(flow.waterfallCrownX[0]).toBe(5);
    expect(flow.waterfallCrownZ[0]).toBe(3);
    expect(flow.waterfallLowerCellX[0]).toBe(6);
    expect(flow.waterfallLowerCellZ[0]).toBe(3);
    expect(flow.waterDepth[landingIndex]).toBeGreaterThan(0);
    expect(flow.waterDepth[sideIndex]).toBe(0);
    expect(flow.waterDepth[lipIndex]).toBeGreaterThan(0);
  });

  it('carries water from a raised lip onto ground-level cells without a below-ground trench', () => {
    const grid = createLivingTerrainGrid({ width: 8, height: 8, initialHeight: 0 });
    for (let z = 2; z <= 5; z += 1) {
      for (let x = 2; x <= 5; x += 1) setTerrainHeight(grid, x, z, 6);
    }
    const flow = createLivingWaterFlowState(grid);
    setLivingWaterDepth(flow, 5, 3, 1);

    for (let tick = 0; tick < 8; tick += 1) {
      expect(stepLivingWaterFlow(grid, flow, 0.1, { flowRate: 20 })).toBe(true);
    }

    const landingPoolDepth = flow.waterDepth[3 * grid.width + 6]
      + flow.waterDepth[2 * grid.width + 6]
      + flow.waterDepth[4 * grid.width + 6]
      + flow.waterDepth[3 * grid.width + 7];
    expect(grid.heights[3 * grid.width + 6]).toBe(0);
    expect(flow.waterfallCrownCount).toBeGreaterThan(0);
    expect(landingPoolDepth).toBeGreaterThan(0);
    expect(grid.heights.every((height) => height >= 0)).toBe(true);
    expect(flow.waterDepth.every(Number.isFinite)).toBe(true);
  });
});