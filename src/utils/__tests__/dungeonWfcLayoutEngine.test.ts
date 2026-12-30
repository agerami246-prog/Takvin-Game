import { describe, expect, it } from 'vitest';
import {
  buildMultiRoomDungeonMapFromWfc,
  computeWfcRoomArchitecture,
  generateDungeonWfcLayout,
  WFC_CANONICAL_TILE_TYPES,
  WFC_COMPAT_MASK,
  WFC_DIR_BITS,
  WFC_DIR_DX,
  WFC_DIR_DY,
  WFC_OPP_BITS,
  WFC_PROTOTYPE_COUNT,
  WFC_PROTOTYPE_RULES,
  type DungeonWfcLayoutResult,
} from '../dungeonWfcLayoutEngine';

function verifyBitmaskRulesOnGrid(layout: DungeonWfcLayoutResult): boolean {
  const { gridSize, tileMaskByCell } = layout;
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const idx = y * gridSize + x;
      const mask = tileMaskByCell[idx];
      for (let dir = 0; dir < 4; dir += 1) {
        const hasOpen = (mask & WFC_DIR_BITS[dir]) !== 0;
        const nx = x + WFC_DIR_DX[dir];
        const ny = y + WFC_DIR_DY[dir];
        if (nx < 0 || ny < 0 || nx >= gridSize || ny >= gridSize) {
          if (hasOpen) return false; // Never open into void outside grid
        } else {
          const nIdx = ny * gridSize + nx;
          const neighborOpen = (tileMaskByCell[nIdx] & WFC_OPP_BITS[dir]) !== 0;
          if (hasOpen !== neighborOpen) return false; // Mutual N/E/S/W bitmask symmetry
        }
      }
    }
  }
  return true;
}

function runIndependentBfs(layout: DungeonWfcLayoutResult): Set<number> {
  const visited = new Set<number>();
  const queue: number[] = [layout.entryCell.index];
  visited.add(layout.entryCell.index);

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % layout.gridSize;
    const y = (idx - x) / layout.gridSize;
    const mask = layout.tileMaskByCell[idx];

    for (let dir = 0; dir < 4; dir += 1) {
      if ((mask & WFC_DIR_BITS[dir]) === 0) continue;
      const nx = x + WFC_DIR_DX[dir];
      const ny = y + WFC_DIR_DY[dir];
      if (nx < 0 || ny < 0 || nx >= layout.gridSize || ny >= layout.gridSize) continue;
      const nIdx = ny * layout.gridSize + nx;
      if ((layout.tileMaskByCell[nIdx] & WFC_OPP_BITS[dir]) === 0) continue;
      if (!visited.has(nIdx)) {
        visited.add(nIdx);
        queue.push(nIdx);
      }
    }
  }
  return visited;
}

function assertNoNonFiniteLayoutValues(layout: DungeonWfcLayoutResult): void {
  expect(Number.isFinite(layout.seedHash)).toBe(true);
  expect(Number.isFinite(layout.floorLevel)).toBe(true);
  expect(Number.isFinite(layout.gridSize)).toBe(true);
  expect(Number.isFinite(layout.generationMs)).toBe(true);

  for (const cell of layout.cells) {
    expect(Number.isFinite(cell.worldX)).toBe(true);
    expect(Number.isFinite(cell.worldZ)).toBe(true);
    expect(Number.isFinite(cell.openMask)).toBe(true);
    expect(Number.isFinite(cell.bfsDistance)).toBe(true);
    expect(WFC_CANONICAL_TILE_TYPES.includes(cell.tileType)).toBe(true);
  }
  for (const w of layout.walls) {
    expect(Number.isFinite(w.x) && Number.isFinite(w.y) && Number.isFinite(w.z)).toBe(true);
  }
  for (const p of layout.pillars) {
    expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).toBe(true);
  }
  for (const t of layout.torches) {
    expect(Number.isFinite(t.x) && Number.isFinite(t.y) && Number.isFinite(t.z)).toBe(true);
  }
}

describe('dungeonWfcLayoutEngine — Bitmask WFC & BFS Guarantee', () => {
  it('produces identical layouts deterministically for the same seed and floor', () => {
    const a = generateDungeonWfcLayout('crimson_crypt', 2);
    const b = generateDungeonWfcLayout('crimson_crypt', 2);

    expect(a.seedKey).toBe(b.seedKey);
    expect(a.gridSize).toBe(b.gridSize);
    expect(Array.from(a.tileMaskByCell)).toEqual(Array.from(b.tileMaskByCell));
    expect(Array.from(a.waveMasks)).toEqual(Array.from(b.waveMasks));
    expect(a.entryCell.index).toBe(b.entryCell.index);
    expect(a.bossCell.index).toBe(b.bossCell.index);
    expect(a.shrineCell.index).toBe(b.shrineCell.index);
    expect(a.treasureCell.index).toBe(b.treasureCell.index);
  });

  it('produces diverse, valid, BFS-connected layouts across 24 distinct seeds (5x5 & 7x7)', () => {
    const signatures = new Set<string>();

    for (let i = 0; i < 24; i += 1) {
      const floorLevel = i < 12 ? 1 + (i % 3) : 4 + (i % 4);
      const layout = generateDungeonWfcLayout(`dungeon_seed_${i}_alpha`, floorLevel);

      assertNoNonFiniteLayoutValues(layout);

      // Grid size scales cleanly: 5x5 for floors 1-3, 7x7 for floors 4+
      expect(layout.gridSize).toBe(floorLevel >= 4 ? 7 : 5);

      // Strictly under 5ms generation budget
      expect(layout.generationMs).toBeLessThan(5);

      // TypedArray lengths match gridSize^2
      expect(layout.waveMasks).toBeInstanceOf(Uint32Array);
      expect(layout.tileMaskByCell).toBeInstanceOf(Uint32Array);
      expect(layout.waveMasks.length).toBe(layout.gridSize * layout.gridSize);
      expect(layout.tileMaskByCell.length).toBe(layout.gridSize * layout.gridSize);

      // 100% Bitmask N/E/S/W adjacency rule validity
      expect(layout.bfsConnectivity.validAdjacency).toBe(true);
      expect(verifyBitmaskRulesOnGrid(layout)).toBe(true);

      // 100% independent BFS connectivity proof: entry -> shrine, treasure, boss
      const reachable = runIndependentBfs(layout);
      expect(layout.bfsConnectivity.entryToBossConnected).toBe(true);
      expect(reachable.has(layout.entryCell.index)).toBe(true);
      expect(reachable.has(layout.bossCell.index)).toBe(true);
      expect(reachable.has(layout.shrineCell.index)).toBe(true);
      expect(reachable.has(layout.treasureCell.index)).toBe(true);
      expect(layout.bfsConnectivity.reachableSpecialRooms.boss).toBe(true);
      expect(layout.bfsConnectivity.reachableSpecialRooms.shrine).toBe(true);
      expect(layout.bfsConnectivity.reachableSpecialRooms.treasure).toBe(true);
      expect(layout.bossCell.index).not.toBe(layout.entryCell.index);

      // Point light budget strictly capped <= 4 globally
      const activeLights = layout.torches.filter((t) => t.hasLight).length;
      expect(activeLights).toBeLessThanOrEqual(4);

      signatures.add(`${layout.gridSize}:${Array.from(layout.tileMaskByCell).join(',')}`);
    }

    // Must produce genuine structural variety across 24 different seeds
    expect(signatures.size).toBeGreaterThanOrEqual(16);
  });

  it('has symmetric, mathematically consistent precomputed Uint32Array compatibility bitmasks', () => {
    expect(WFC_PROTOTYPE_COUNT).toBe(WFC_PROTOTYPE_RULES.length);
    for (let p = 0; p < WFC_PROTOTYPE_COUNT; p += 1) {
      for (let dir = 0; dir < 4; dir += 1) {
        const oppDir = (dir + 2) & 3;
        const allowed = WFC_COMPAT_MASK[p * 4 + dir];
        for (let q = 0; q < WFC_PROTOTYPE_COUNT; q += 1) {
          const pAllowsQ = (allowed & (1 << q)) !== 0;
          const qAllowsP = (WFC_COMPAT_MASK[q * 4 + oppDir] & (1 << p)) !== 0;
          expect(pAllowsQ).toBe(qAllowsP);
        }
      }
    }
  });

  it('safely guards invalid, NaN, negative floor, and out-of-range gridSize inputs', () => {
    const weird1 = generateDungeonWfcLayout('', Number.NaN, {
      gridSize: Number.POSITIVE_INFINITY,
      maxAttempts: -5,
      cellWorldSize: Number.NaN,
    });
    assertNoNonFiniteLayoutValues(weird1);
    expect(weird1.floorLevel).toBe(1);
    expect(weird1.gridSize === 5 || weird1.gridSize === 7).toBe(true);
    expect(weird1.bfsConnectivity.entryToBossConnected).toBe(true);
    expect(weird1.bfsConnectivity.validAdjacency).toBe(true);

    const weird2 = generateDungeonWfcLayout('neg_floor_test', -42, {
      gridSize: -10,
      maxAttempts: 999,
      cellWorldSize: -5,
    });
    assertNoNonFiniteLayoutValues(weird2);
    expect(weird2.floorLevel).toBe(1);
    expect(weird2.gridSize).toBe(5);
    expect(weird2.bfsConnectivity.entryToBossConnected).toBe(true);
    expect(weird2.bfsConnectivity.validAdjacency).toBe(true);
  });

  it('synchronizes cleanly with MultiRoomDungeonMap for DungeonMinimapHud and room architecture', () => {
    const layout = generateDungeonWfcLayout('abyss_sanctum', 5, { gridSize: 7 });
    const map = buildMultiRoomDungeonMapFromWfc(layout, { hasHotelRumor: true });

    expect(map.entranceRoomId).toBeTruthy();
    expect(map.bossRoomId).toBeTruthy();
    expect(map.entranceRoomId).not.toBe(map.bossRoomId);
    expect(map.rooms[map.entranceRoomId]?.type).toBe('entrance');
    expect(map.rooms[map.bossRoomId]?.type).toBe('boss');

    // Verify minimap BFS connectivity matches WFC guarantee
    const visited = new Set<string>([map.entranceRoomId]);
    const queue = [map.entranceRoomId];
    while (queue.length > 0) {
      const id = queue.shift()!;
      const node = map.rooms[id];
      expect(node).toBeDefined();
      for (const nextId of Object.values(node.connections)) {
        if (nextId && !visited.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }
    expect(visited.has(map.bossRoomId)).toBe(true);

    // Room architecture plan stays strictly outside combat arena X in [-6.2, 6.2] and caps torch lights <= 4
    const highPlan = computeWfcRoomArchitecture(
      layout,
      layout.bossCell.x,
      layout.bossCell.y,
      'boss',
      false,
    );
    const lowPlan = computeWfcRoomArchitecture(
      layout,
      layout.bossCell.x,
      layout.bossCell.y,
      'boss',
      true,
    );

    expect(highPlan.pillarInstances.every((p) => Math.abs(p.x) >= 6.8)).toBe(true);
    expect(highPlan.wallBlockInstances.every((b) => Math.abs(b.x) >= 7.8)).toBe(true);
    expect(highPlan.torchMounts.filter((t) => t.hasLight).length).toBeLessThanOrEqual(4);
    expect(lowPlan.mossTuftInstances.length).toBe(0);
    expect(lowPlan.wallBlockInstances.length).toBeLessThanOrEqual(highPlan.wallBlockInstances.length);
  });
});
