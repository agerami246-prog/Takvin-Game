/**
 * @file tacticalSiegeMapEngine.ts
 * @description Roadmap 5 — Wave 1, Phase 1 (Global Phase 181/200):
 * Pure, deterministic, Zero-Allocation tactical siege grid engine for Takvin.
 * Builds city walls, main gate, flank gates, high ground, archer towers, and central plaza
 * on flat Uint8Array / Float32Array buffers ready for Flow Field & InstancedMesh rendering.
 */

export const TACTICAL_SIEGE_MAP_STORAGE_PREFIX = 'takvin_tactical_siege_map_v1_' as const;
export const TACTICAL_SIEGE_SCHEMA_VERSION = 2 as const;

export const SIEGE_TILE_OPEN = 0 as const;
export const SIEGE_TILE_WALL = 1 as const;
export const SIEGE_TILE_MAIN_GATE = 2 as const;
export const SIEGE_TILE_FLANK_GATE = 3 as const;
export const SIEGE_TILE_HIGH_GROUND = 4 as const;
export const SIEGE_TILE_CENTRAL_PLAZA = 5 as const;
export const SIEGE_TILE_TOWER = 6 as const;
export const SIEGE_TILE_BREACH = 7 as const;

export type SiegeTileCode =
  | typeof SIEGE_TILE_OPEN
  | typeof SIEGE_TILE_WALL
  | typeof SIEGE_TILE_MAIN_GATE
  | typeof SIEGE_TILE_FLANK_GATE
  | typeof SIEGE_TILE_HIGH_GROUND
  | typeof SIEGE_TILE_CENTRAL_PLAZA
  | typeof SIEGE_TILE_TOWER
  | typeof SIEGE_TILE_BREACH;

export type SiegeFlankId = 'main_gate' | 'left_flank' | 'right_flank' | 'central_plaza';

export interface SiegePointOfInterest {
  readonly id: SiegeFlankId;
  readonly labelFa: string;
  readonly labelEn: string;
  readonly cellX: number;
  readonly cellZ: number;
  readonly elevation: number;
}

export interface TacticalSiegeMapGrid {
  readonly seed: number;
  readonly cityTier: number;
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  /** Flat row-major Uint8Array of SiegeTileCode (length = width * height) */
  readonly tiles: Uint8Array;
  /** Flat row-major Float32Array of elevation in world meters (length = width * height) */
  readonly elevations: Float32Array;
  readonly pointsOfInterest: readonly SiegePointOfInterest[];
  readonly towerCells: readonly { readonly cellX: number; readonly cellZ: number }[];
  readonly wallCount: number;
  readonly breachCount: number;
}

export interface TacticalSiegeMapSavedSummary {
  readonly schemaVersion: typeof TACTICAL_SIEGE_SCHEMA_VERSION;
  readonly seed: number;
  readonly cityTier: number;
  readonly width: number;
  readonly height: number;
  readonly breachedCellIndices: readonly number[];
  readonly updatedAtMs: number;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  return rounded < min ? min : rounded > max ? max : rounded;
}

function nextSeeded(state: number): number {
  let x = state | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

export function getSiegeCellIndex(width: number, cellX: number, cellZ: number): number {
  return cellZ * width + cellX;
}

export function isSiegeCellInBounds(map: TacticalSiegeMapGrid, cellX: number, cellZ: number): boolean {
  return cellX >= 0 && cellX < map.width && cellZ >= 0 && cellZ < map.height;
}

export function isSiegeTilePassable(tile: number): boolean {
  return tile !== SIEGE_TILE_WALL && tile !== SIEGE_TILE_TOWER;
}

export function isSiegeTileGate(tile: number): boolean {
  return tile === SIEGE_TILE_MAIN_GATE || tile === SIEGE_TILE_FLANK_GATE;
}

export function createTacticalSiegeMap(
  seedInput: number,
  cityTierInput = 1,
  gridSizeInput = 32,
): TacticalSiegeMapGrid {
  const seed = (Number.isFinite(seedInput) ? Math.abs(Math.floor(seedInput)) : 181) || 181;
  const cityTier = clampInt(cityTierInput, 1, 10, 1);
  const width = clampInt(gridSizeInput, 16, 48, 32);
  const height = width;
  const cellSize = 2.0;

  const totalCells = width * height;
  const tiles = new Uint8Array(totalCells);
  const elevations = new Float32Array(totalCells);

  const wallMinX = Math.floor(width * 0.22);
  const wallMaxX = Math.floor(width * 0.78);
  const wallMinZ = Math.floor(height * 0.22);
  const wallMaxZ = Math.floor(height * 0.68);
  const centerX = Math.floor(width * 0.5);
  const centerZ = Math.floor((wallMinZ + wallMaxZ) * 0.5);

  let prng = (seed ^ 0x5f3759df) >>> 0;
  let wallCount = 0;

  // Fill base subtle elevation noise
  for (let z = 0; z < height; z++) {
    for (let x = 0; x < width; x++) {
      prng = nextSeeded(prng);
      const idx = z * width + x;
      elevations[idx] = ((prng & 0xff) / 255) * 0.35;
    }
  }

  // City perimeter walls
  for (let x = wallMinX; x <= wallMaxX; x++) {
    tiles[wallMinZ * width + x] = SIEGE_TILE_WALL;
    elevations[wallMinZ * width + x] = 3.2;
    tiles[wallMaxZ * width + x] = SIEGE_TILE_WALL;
    elevations[wallMaxZ * width + x] = 3.2;
    wallCount += 2;
  }
  for (let z = wallMinZ + 1; z < wallMaxZ; z++) {
    tiles[z * width + wallMinX] = SIEGE_TILE_WALL;
    elevations[z * width + wallMinX] = 3.2;
    tiles[z * width + wallMaxX] = SIEGE_TILE_WALL;
    elevations[z * width + wallMaxX] = 3.2;
    wallCount += 2;
  }

  // Main Gate (South wall facing attacker deployment at Z > wallMaxZ)
  for (let dx = -1; dx <= 1; dx++) {
    const gx = centerX + dx;
    const idx = wallMaxZ * width + gx;
    if (tiles[idx] === SIEGE_TILE_WALL) wallCount -= 1;
    tiles[idx] = SIEGE_TILE_MAIN_GATE;
    elevations[idx] = 0.6;
  }

  // Left and Right Flank Gates
  const leftFlankZ = centerZ;
  const rightFlankZ = centerZ;
  const leftIdx = leftFlankZ * width + wallMinX;
  const rightIdx = rightFlankZ * width + wallMaxX;
  if (tiles[leftIdx] === SIEGE_TILE_WALL) wallCount -= 1;
  if (tiles[rightIdx] === SIEGE_TILE_WALL) wallCount -= 1;
  tiles[leftIdx] = SIEGE_TILE_FLANK_GATE;
  elevations[leftIdx] = 0.5;
  tiles[rightIdx] = SIEGE_TILE_FLANK_GATE;
  elevations[rightIdx] = 0.5;

  // Archer Towers at 4 corners + 2 flanking the main gate
  const towerCoords: Array<{ cellX: number; cellZ: number }> = [
    { cellX: wallMinX, cellZ: wallMinZ },
    { cellX: wallMaxX, cellZ: wallMinZ },
    { cellX: wallMinX, cellZ: wallMaxZ },
    { cellX: wallMaxX, cellZ: wallMaxZ },
    { cellX: Math.max(wallMinX + 1, centerX - 2), cellZ: wallMaxZ },
    { cellX: Math.min(wallMaxX - 1, centerX + 2), cellZ: wallMaxZ },
  ];
  for (let i = 0; i < towerCoords.length; i++) {
    const tc = towerCoords[i];
    const idx = tc.cellZ * width + tc.cellX;
    if (tiles[idx] === SIEGE_TILE_WALL) wallCount -= 1;
    tiles[idx] = SIEGE_TILE_TOWER;
    elevations[idx] = 5.4 + cityTier * 0.25;
  }

  // High ground ridges outside left & right flanks for tactical archer advantage
  const ridgeZStart = Math.min(height - 3, wallMaxZ + 2);
  const ridgeZEnd = Math.min(height - 2, wallMaxZ + 5);
  for (let z = ridgeZStart; z <= ridgeZEnd; z++) {
    for (let x = Math.max(1, wallMinX - 3); x <= Math.max(2, wallMinX - 1); x++) {
      tiles[z * width + x] = SIEGE_TILE_HIGH_GROUND;
      elevations[z * width + x] = 2.4;
    }
    for (let x = Math.min(width - 2, wallMaxX + 1); x <= Math.min(width - 2, wallMaxX + 3); x++) {
      tiles[z * width + x] = SIEGE_TILE_HIGH_GROUND;
      elevations[z * width + x] = 2.4;
    }
  }

  // Central Plaza (3x3 objective zone inside the city)
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const idx = (centerZ + dz) * width + (centerX + dx);
      tiles[idx] = SIEGE_TILE_CENTRAL_PLAZA;
      elevations[idx] = 1.0;
    }
  }

  const pointsOfInterest: SiegePointOfInterest[] = [
    {
      id: 'main_gate',
      labelFa: 'دروازه اصلی شهر',
      labelEn: 'Main City Gate',
      cellX: centerX,
      cellZ: wallMaxZ,
      elevation: 0.6,
    },
    {
      id: 'left_flank',
      labelFa: 'جناح غربی بارو',
      labelEn: 'West Flank Gate',
      cellX: wallMinX,
      cellZ: leftFlankZ,
      elevation: 0.5,
    },
    {
      id: 'right_flank',
      labelFa: 'جناح شرقی بارو',
      labelEn: 'East Flank Gate',
      cellX: wallMaxX,
      cellZ: rightFlankZ,
      elevation: 0.5,
    },
    {
      id: 'central_plaza',
      labelFa: 'میدان مرکزی ارگ',
      labelEn: 'Central Citadel Plaza',
      cellX: centerX,
      cellZ: centerZ,
      elevation: 1.0,
    },
  ];

  return {
    seed,
    cityTier,
    width,
    height,
    cellSize,
    tiles,
    elevations,
    pointsOfInterest,
    towerCells: towerCoords,
    wallCount: Math.max(0, wallCount),
    breachCount: 0,
  };
}

export function markMapBreachCell(
  map: TacticalSiegeMapGrid,
  cellX: number,
  cellZ: number,
): TacticalSiegeMapGrid {
  if (!isSiegeCellInBounds(map, cellX, cellZ)) return map;
  const idx = getSiegeCellIndex(map.width, cellX, cellZ);
  const current = map.tiles[idx];
  if (current === SIEGE_TILE_BREACH) return map;
  if (
    current !== SIEGE_TILE_WALL &&
    current !== SIEGE_TILE_MAIN_GATE &&
    current !== SIEGE_TILE_FLANK_GATE
  ) {
    return map;
  }
  map.tiles[idx] = SIEGE_TILE_BREACH;
  map.elevations[idx] = 0.3;
  return {
    ...map,
    wallCount: current === SIEGE_TILE_WALL ? Math.max(0, map.wallCount - 1) : map.wallCount,
    breachCount: map.breachCount + 1,
  };
}

/**
 * Returns attacker damage/range elevation multiplier (0.85..1.25).
 */
export function getElevationAdvantage(
  map: TacticalSiegeMapGrid,
  attackerX: number,
  attackerZ: number,
  defenderX: number,
  defenderZ: number,
): number {
  if (
    !isSiegeCellInBounds(map, attackerX, attackerZ) ||
    !isSiegeCellInBounds(map, defenderX, defenderZ)
  ) {
    return 1.0;
  }
  const elevA = map.elevations[getSiegeCellIndex(map.width, attackerX, attackerZ)];
  const elevD = map.elevations[getSiegeCellIndex(map.width, defenderX, defenderZ)];
  const delta = elevA - elevD;
  if (delta >= 1.5) return 1.2;
  if (delta >= 0.7) return 1.1;
  if (delta <= -1.5) return 0.88;
  return 1.0;
}

export function serializeTacticalSiegeMapSummary(
  map: TacticalSiegeMapGrid,
  nowMs = Date.now(),
): TacticalSiegeMapSavedSummary {
  const breachedCellIndices: number[] = [];
  for (let i = 0; i < map.tiles.length; i++) {
    if (map.tiles[i] === SIEGE_TILE_BREACH) {
      breachedCellIndices.push(i);
    }
  }
  return {
    schemaVersion: TACTICAL_SIEGE_SCHEMA_VERSION,
    seed: map.seed,
    cityTier: map.cityTier,
    width: map.width,
    height: map.height,
    breachedCellIndices,
    updatedAtMs: Number.isFinite(nowMs) ? nowMs : 0,
  };
}

export function buildTacticalSiegeMapStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_MAP_STORAGE_PREFIX}${safeId}`;
}
