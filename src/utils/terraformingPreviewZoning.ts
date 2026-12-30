import {
  LivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
} from './livingTerrainGridEngine';
import {
  LivingWaterFlowState,
  setLivingWaterDepth,
  setLivingWaterSource,
} from './livingWaterFlowEngine';
import type { LivingTectonicVolcanismState } from './livingTectonicVolcanismEngine';
import type { LivingCrystalGeodeState } from './livingCrystalGeodeEngine';
import type { LivingAeolianWindState } from './livingAeolianWindEngine';
import type { LivingMangroveEstuaryState } from './livingMangroveEstuaryEngine';
import type { LivingCoralReefState } from './livingCoralReefEngine';
import type { LivingGlacierIcefieldState } from './livingGlacierIcefieldEngine';
import type { LivingGeothermalVentsState } from './livingGeothermalVentsEngine';

export type PreviewLayerZoneId =
  | 'volcanism'
  | 'crystalGeode'
  | 'glacierIcefield'
  | 'geothermal'
  | 'aeolian'
  | 'mangroveEstuary'
  | 'coralReef'
  | 'bioluminescentFlora';

export interface PreviewGridZoneBounds {
  readonly id: PreviewLayerZoneId;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly minHeight: number;
  readonly maxHeight: number;
  readonly maxSlope: number;
  readonly requiresWater: boolean;
  readonly forbidsWater: boolean;
  readonly scaleMultiplier: number;
}

export interface PreviewDefaultSystemToggles {
  readonly erosion: boolean;
  readonly geothermal: boolean;
  readonly aeolian: boolean;
  readonly weather: boolean;
  readonly stormAurora: boolean;
  readonly volcanism: boolean;
  readonly crystalGeode: boolean;
  readonly bioluminescentFlora: boolean;
  readonly coralReef: boolean;
  readonly mangroveEstuary: boolean;
  readonly glacierIcefield: boolean;
}

/**
 * Clean, uncluttered default state for `?preview=terraforming`:
 * Core terrain, 2–3 natural cliff waterfalls, lagoon water, warm sunset atmosphere,
 * lush moisture/forest grove, plus only 2 balanced accent layers (riverbed erosion + coastal mangroves).
 * All heavier/exotic phenomena start OFF and can be toggled from the bottom drawer tabs.
 */
export const DEFAULT_PREVIEW_SYSTEM_TOGGLES: PreviewDefaultSystemToggles = Object.freeze({
  erosion: true,
  geothermal: false,
  aeolian: false,
  weather: false,
  stormAurora: false,
  volcanism: false,
  crystalGeode: false,
  bioluminescentFlora: false,
  coralReef: false,
  mangroveEstuary: true,
  glacierIcefield: false,
});

/**
 * Non-overlapping spatial zones on the 24x24 preview terrain grid.
 * Each layer receives a dedicated ecological niche and realistic natural scale.
 */
export const PREVIEW_LAYER_ZONES: Readonly<Record<PreviewLayerZoneId, PreviewGridZoneBounds>> =
  Object.freeze({
    volcanism: Object.freeze({
      id: 'volcanism',
      minX: 2,
      maxX: 7,
      minZ: 2,
      maxZ: 7,
      minHeight: 3.4,
      maxHeight: 11.5,
      maxSlope: 0.72,
      requiresWater: false,
      forbidsWater: true,
      scaleMultiplier: 0.48,
    }),
    crystalGeode: Object.freeze({
      id: 'crystalGeode',
      minX: 9,
      maxX: 14,
      minZ: 2,
      maxZ: 6,
      minHeight: 3.2,
      maxHeight: 11.5,
      maxSlope: 0.72,
      requiresWater: false,
      forbidsWater: true,
      scaleMultiplier: 0.5,
    }),
    glacierIcefield: Object.freeze({
      id: 'glacierIcefield',
      minX: 16,
      maxX: 21,
      minZ: 2,
      maxZ: 7,
      minHeight: 3.4,
      maxHeight: 12,
      maxSlope: 1.45,
      requiresWater: false,
      forbidsWater: true,
      scaleMultiplier: 0.62,
    }),
    geothermal: Object.freeze({
      id: 'geothermal',
      minX: 3,
      maxX: 7,
      minZ: 9,
      maxZ: 13,
      minHeight: 1.8,
      maxHeight: 6.2,
      maxSlope: 0.52,
      requiresWater: false,
      forbidsWater: true,
      scaleMultiplier: 0.68,
    }),
    aeolian: Object.freeze({
      id: 'aeolian',
      minX: 2,
      maxX: 9,
      minZ: 15,
      maxZ: 21,
      minHeight: 0.9,
      maxHeight: 4.0,
      maxSlope: 0.36,
      requiresWater: false,
      forbidsWater: true,
      scaleMultiplier: 0.66,
    }),
    bioluminescentFlora: Object.freeze({
      id: 'bioluminescentFlora',
      minX: 10,
      maxX: 13,
      minZ: 15,
      maxZ: 20,
      minHeight: 0.5,
      maxHeight: 3.2,
      maxSlope: 0.42,
      requiresWater: false,
      forbidsWater: false,
      scaleMultiplier: 0.72,
    }),
    mangroveEstuary: Object.freeze({
      id: 'mangroveEstuary',
      minX: 13,
      maxX: 21,
      minZ: 16,
      maxZ: 21,
      minHeight: 0.1,
      maxHeight: 1.45,
      maxSlope: 0.34,
      requiresWater: false,
      forbidsWater: false,
      scaleMultiplier: 0.78,
    }),
    coralReef: Object.freeze({
      id: 'coralReef',
      minX: 15,
      maxX: 21,
      minZ: 9,
      maxZ: 16,
      minHeight: 0.0,
      maxHeight: 0.95,
      maxSlope: 0.35,
      requiresWater: true,
      forbidsWater: false,
      scaleMultiplier: 0.72,
    }),
  });

/**
 * Distinct natural waterfall spillway notches carved along the eastern/southern rim
 * of the central elevated spring plateau.
 */
export const PREVIEW_WATERFALL_SPOUT_CELLS: ReadonlyArray<readonly [number, number]> =
  Object.freeze([
    Object.freeze([14, 9] as const),
    Object.freeze([14, 12] as const),
    Object.freeze([12, 13] as const),
  ]);

export const PREVIEW_MAX_WATERFALL_SPOUTS = 3;
export const PREVIEW_LAKE_WATER_LEVEL = 1.12;
export const PREVIEW_FLORA_WATER_CLEARANCE = 0.15;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function resolveSafeCellSize(grid: LivingTerrainGrid | null | undefined): number {
  const raw = grid?.cellSize;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 1.15;
}

/**
 * Zero-allocation bilinear terrain height sampler at exact world (worldX, worldZ).
 * Eliminates floating or clipping meshes when instances are offset/jittered across sloped cells.
 */
export function sampleBilinearTerrainHeight(
  grid: LivingTerrainGrid | null | undefined,
  worldX: number,
  worldZ: number,
): number {
  if (
    !grid ||
    !grid.heights ||
    grid.width < 2 ||
    grid.height < 2 ||
    !Number.isFinite(worldX) ||
    !Number.isFinite(worldZ)
  ) {
    return 0;
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const gx = clamp((worldX + halfSpanX) / cellSize, 0, width - 1);
  const gz = clamp((worldZ + halfSpanZ) / cellSize, 0, height - 1);

  const x0 = Math.min(width - 2, Math.floor(gx));
  const z0 = Math.min(height - 2, Math.floor(gz));
  const x1 = x0 + 1;
  const z1 = z0 + 1;
  const fx = gx - x0;
  const fz = gz - z0;

  const h00 = grid.heights[z0 * width + x0];
  const h10 = grid.heights[z0 * width + x1];
  const h01 = grid.heights[z1 * width + x0];
  const h11 = grid.heights[z1 * width + x1];

  const s00 = Number.isFinite(h00) ? h00 : 0;
  const s10 = Number.isFinite(h10) ? h10 : s00;
  const s01 = Number.isFinite(h01) ? h01 : s00;
  const s11 = Number.isFinite(h11) ? h11 : s00;

  // Match THREE.BufferGeometry quad triangulation (triangle split along (x0,z0)-(x1,z1) / (x1,z0)-(x0,z1))
  const hx0 = s00 + (s10 - s00) * fx;
  const hx1 = s01 + (s11 - s01) * fx;
  const result = hx0 + (hx1 - hx0) * fz;
  return Number.isFinite(result) ? result : 0;
}

/**
 * Zero-allocation bilinear surface sampler returning terrainHeight + waterDepth
 * at exact world (worldX, worldZ). Used to seat rain ripples and floating surface decals.
 */
export function sampleBilinearWaterSurfaceY(
  grid: LivingTerrainGrid | null | undefined,
  flow: LivingWaterFlowState | null | undefined,
  worldX: number,
  worldZ: number,
): number {
  const terrainY = sampleBilinearTerrainHeight(grid, worldX, worldZ);
  if (
    !grid ||
    !flow ||
    !flow.waterDepth ||
    flow.width !== grid.width ||
    flow.height !== grid.height ||
    !Number.isFinite(worldX) ||
    !Number.isFinite(worldZ)
  ) {
    return terrainY;
  }

  const width = grid.width | 0;
  const height = grid.height | 0;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  const gx = clamp((worldX + halfSpanX) / cellSize, 0, width - 1);
  const gz = clamp((worldZ + halfSpanZ) / cellSize, 0, height - 1);

  const x0 = Math.min(width - 2, Math.floor(gx));
  const z0 = Math.min(height - 2, Math.floor(gz));
  const x1 = x0 + 1;
  const z1 = z0 + 1;
  const fx = gx - x0;
  const fz = gz - z0;

  const d00 = flow.waterDepth[z0 * width + x0];
  const d10 = flow.waterDepth[z0 * width + x1];
  const d01 = flow.waterDepth[z1 * width + x0];
  const d11 = flow.waterDepth[z1 * width + x1];

  const w00 = Number.isFinite(d00) && d00 > 0 ? d00 : 0;
  const w10 = Number.isFinite(d10) && d10 > 0 ? d10 : 0;
  const w01 = Number.isFinite(d01) && d01 > 0 ? d01 : 0;
  const w11 = Number.isFinite(d11) && d11 > 0 ? d11 : 0;

  const wx0 = w00 + (w10 - w00) * fx;
  const wx1 = w01 + (w11 - w01) * fx;
  const waterDepth = wx0 + (wx1 - wx0) * fz;

  return terrainY + (Number.isFinite(waterDepth) && waterDepth > 0 ? waterDepth : 0);
}

/**
 * Returns the maximum height delta between a cell and its 4-neighbors (in world units).
 * Used to prevent flat discs or wide skirts from overhanging sharp cliff drops.
 */
export function sampleCellMaxNeighborDrop(
  grid: LivingTerrainGrid | null | undefined,
  x: number,
  z: number,
): number {
  if (!grid || !grid.heights || grid.width < 2 || grid.height < 2) return 0;
  const cx = clamp(Math.round(x), 0, grid.width - 1);
  const cz = clamp(Math.round(z), 0, grid.height - 1);
  const width = grid.width;
  const centerH = grid.heights[cz * width + cx];
  if (!Number.isFinite(centerH)) return 0;

  let maxDiff = 0;
  if (cx > 0) {
    const h = grid.heights[cz * width + (cx - 1)];
    if (Number.isFinite(h)) maxDiff = Math.max(maxDiff, Math.abs(centerH - h));
  }
  if (cx < width - 1) {
    const h = grid.heights[cz * width + (cx + 1)];
    if (Number.isFinite(h)) maxDiff = Math.max(maxDiff, Math.abs(centerH - h));
  }
  if (cz > 0) {
    const h = grid.heights[(cz - 1) * width + cx];
    if (Number.isFinite(h)) maxDiff = Math.max(maxDiff, Math.abs(centerH - h));
  }
  if (cz < grid.height - 1) {
    const h = grid.heights[(cz + 1) * width + cx];
    if (Number.isFinite(h)) maxDiff = Math.max(maxDiff, Math.abs(centerH - h));
  }
  return maxDiff;
}

export function getPreviewLayerZone(layerId: PreviewLayerZoneId): PreviewGridZoneBounds {
  return PREVIEW_LAYER_ZONES[layerId];
}

export function getPreviewLayerScaleMultiplier(layerId: PreviewLayerZoneId): number {
  return PREVIEW_LAYER_ZONES[layerId].scaleMultiplier;
}

export function isCellInPreviewZone(
  x: number,
  z: number,
  layerId: PreviewLayerZoneId,
  grid?: LivingTerrainGrid | null,
  flow?: LivingWaterFlowState | null,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const zone = PREVIEW_LAYER_ZONES[layerId];
  const ix = Math.round(x);
  const iz = Math.round(z);

  if (ix < zone.minX || ix > zone.maxX || iz < zone.minZ || iz > zone.maxZ) {
    return false;
  }

  if (grid && ix >= 0 && iz >= 0 && ix < grid.width && iz < grid.height) {
    const idx = iz * grid.width + ix;
    const h = grid.heights[idx];
    const slope = grid.slopes[idx];
    if (!Number.isFinite(h) || h < zone.minHeight || h > zone.maxHeight) {
      return false;
    }
    if (Number.isFinite(slope) && slope > zone.maxSlope) {
      return false;
    }
    if (flow && idx < flow.waterDepth.length) {
      const depth = Number.isFinite(flow.waterDepth[idx]) ? flow.waterDepth[idx] : 0;
      if (zone.requiresWater && depth < 0.08) return false;
      if (zone.forbidsWater && depth > 0.04) return false;
    }
  }

  return true;
}

/**
 * Sculpts a natural, tiered 24x24 preview terrain with distinct non-overlapping ecological zones:
 * - NW Volcanic highland ridge (x: 2..7, z: 2..7)
 * - North-Central Crystal Geode crag (x: 9..14, z: 2..6)
 * - NE Alpine Glacier peak (x: 16..21, z: 2..7)
 * - Central spring terrace with a raised rock lip and 3 carved waterfall spillway notches
 * - Lower East/South lagoon basin & shallow tidal shoreline for Coral & Mangroves
 * - Dry SW arid terrace for Aeolian sand dunes
 */
export function sculptCuratedPreviewTerrain(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
): void {
  if (!grid || !flow || grid.width < 8 || grid.height < 8) return;

  const width = grid.width;
  const height = grid.height;

  for (let z = 0; z < height; z += 1) {
    for (let x = 0; x < width; x += 1) {
      // Base gentle island relief sloping from NW highlands toward SE lagoon
      const normX = x / (width - 1);
      const normZ = z / (height - 1);
      const edgeDist = Math.min(x, z, width - 1 - x, height - 1 - z);
      const edgeTaper = clamp(edgeDist / 2.2, 0.25, 1);

      let h = 1.65 + (1 - normX) * 0.85 + (1 - normZ) * 0.75;
      h += Math.sin(x * 0.48 + z * 0.32) * 0.22 + Math.cos(x * 0.27 - z * 0.55) * 0.18;

      // 1. NW Volcanic rocky highland (x: 2..7, z: 2..7)
      const dVolcano = Math.hypot(x - 4.5, z - 4.5);
      if (dVolcano < 4.8) {
        const t = clamp(1 - dVolcano / 4.8, 0, 1);
        h = Math.max(h, 2.2 + t * t * 4.3);
      }

      // 2. North-Central Crystal Geode mineral ridge (x: 9..14, z: 2..6)
      const dGeode = Math.hypot((x - 11.5) * 0.85, (z - 4.0) * 1.05);
      if (dGeode < 4.2) {
        const t = clamp(1 - dGeode / 4.2, 0, 1);
        h = Math.max(h, 2.4 + t * t * 3.8);
      }

      // 3. NE Alpine Glacier massif (x: 16..21, z: 2..7)
      const dGlacier = Math.hypot(x - 18.8, z - 4.2);
      if (dGlacier < 4.6) {
        const t = clamp(1 - dGlacier / 4.6, 0, 1);
        h = Math.max(h, 2.8 + t * t * 5.2);
      }

      // 4. Central elevated spring plateau (x: 8..14, z: 8..13) with raised solid rock rim
      if (x >= 8 && x <= 14 && z >= 8 && z <= 13) {
        const isRim = x === 8 || x === 9 || x === 14 || z === 8 || z === 13;
        const plateauBase = isRim ? 6.08 : 5.38;
        const subtleUndulation = Math.sin(x * 0.9 + z * 0.7) * 0.06;
        h = Math.max(h, plateauBase + subtleUndulation);
      }

      // 5. Lower Eastern/Southern plunge lagoon basin (x: 15..21, z: 9..18)
      const dLagoon = Math.hypot((x - 18.0) * 0.88, (z - 13.8) * 0.72);
      if (dLagoon < 4.8) {
        const t = clamp(1 - dLagoon / 4.8, 0, 1);
        const basinH = 0.25 + (1 - t * t) * 1.15;
        h = Math.min(h, basinH);
      }

      // Gentle shallow tidal estuary shelf along southern lagoon edge (x: 13..21, z: 16..21)
      // Outer bank (z >= 19) rises gently above waterLevel + 0.15 so coastal vegetation stays on dry shore
      if (x >= 13 && x <= 21 && z >= 16 && z <= 21) {
        if (z >= 19) {
          const bankBlend = clamp((z - 19) / 2.5, 0, 1);
          const bankH = 1.32 + bankBlend * 0.08 + Math.sin(x * 0.7) * 0.03;
          h = clamp(bankH, 1.3, 1.43);
        } else {
          const shoreBlend = clamp((z - 15.5) / 5.5, 0, 1);
          const shelfH = 0.48 + shoreBlend * 0.62 + Math.sin(x * 0.7) * 0.08;
          h = Math.min(h, shelfH);
        }
      }

      // 6. Dry SW arid dune terrace (x: 2..9, z: 15..21): smooth gentle sand shelf
      if (x >= 2 && x <= 9 && z >= 15 && z <= 21) {
        h = 1.65 + Math.sin(x * 0.45) * 0.28 + Math.cos(z * 0.42) * 0.22;
      }

      // 7. West-Central geothermal terrace (x: 3..7, z: 9..13)
      if (x >= 3 && x <= 7 && z >= 9 && z <= 13) {
        h = clamp(2.8 + (7 - x) * 0.14 + Math.sin(z * 0.6) * 0.18, 2.3, 3.8);
      }

      const taperedHeight = clamp(h * (0.72 + edgeTaper * 0.28), 0.18, 9.6);
      const isDrySouthernBank = x >= 13 && x <= 21 && z >= 19 && z <= 21;
      setTerrainHeight(
        grid,
        x,
        z,
        isDrySouthernBank ? Math.max(1.31, Math.min(1.43, h)) : taperedHeight,
      );
    }
  }

  // Carve a tighter internal upper spring basin on the central plateau leading cleanly ONLY to 3 spillway notches
  const upperStreamCells: ReadonlyArray<readonly [number, number, number]> = [
    // Compact inner spring pool & feeder channels (well inside the thick west/north rock rim)
    [11, 10, 5.12],
    [12, 10, 5.04],
    [13, 10, 4.98],
    [12, 11, 5.04],
    [13, 11, 4.98],
    [12, 12, 5.06],
    [13, 12, 5.0],
    // Notch 1: East-North spillway at (14, 9) -> 2-tier cascade into (15, 9) -> (16, 9)
    [13, 9, 4.92],
    [14, 9, 4.76],
    // Notch 2: Main East-Central spillway at (14, 12) -> 3-tier cascade across rocky ledges
    [14, 12, 4.96],
    // Notch 3: South spillway at (12, 13) -> 2-tier cascade into (12, 14) -> (13, 14)
    [12, 13, 4.82],
  ];

  for (let i = 0; i < upperStreamCells.length; i += 1) {
    const [cx, cz, ch] = upperStreamCells[i];
    if (cx < width && cz < height) {
      setTerrainHeight(grid, cx, cz, ch);
    }
  }

  // Sculpt stepped cascading rock ledges and plunge basins immediately outside the 3 spillway notches
  const plungeCells: ReadonlyArray<readonly [number, number, number]> = [
    // Notch 1 (East-North): 2-tier rock step into lagoon
    [15, 9, 1.48],
    [16, 9, 0.35],
    // Notch 2 (Main Hero Waterfall): 3-tier cascading rock ledges with flanking stone buttresses
    [15, 11, 2.32],
    [15, 13, 2.26],
    [15, 12, 1.92],
    [16, 11, 2.05],
    [16, 13, 1.98],
    [16, 12, 1.76],
    [17, 12, 1.2],
    [18, 12, 0.36],
    // Notch 3 (South): 2-tier rock shelf into shallow plunge channel
    [12, 14, 1.68],
    [13, 14, 0.78],
    [14, 14, 0.45],
    [15, 14, 0.38],
  ];
  for (let i = 0; i < plungeCells.length; i += 1) {
    const [px, pz, ph] = plungeCells[i];
    if (px < width && pz < height) {
      setTerrainHeight(grid, px, pz, ph);
    }
  }

  // Keep every non-notch rim wall solidly raised so upper pool water stays strictly contained inside the rock basin
  const solidRimCells: ReadonlyArray<readonly [number, number]> = [
    [14, 8],
    [14, 10],
    [14, 11],
    [14, 13],
    [13, 13],
    [11, 13],
    [10, 13],
    [9, 13],
    [8, 13],
    [10, 9],
    [10, 10],
    [10, 11],
    [10, 12],
    [9, 8],
    [10, 8],
    [11, 8],
    [12, 8],
    [13, 8],
  ];
  for (let i = 0; i < solidRimCells.length; i += 1) {
    const [rx, rz] = solidRimCells[i];
    if (rx < width && rz < height) {
      setTerrainHeight(grid, rx, rz, 6.18);
    }
  }

  recomputeTerrainSlopesAndSoil(grid);

  // Plant a gentle, contained mountain spring feeding the 3 notches & prime the lower lagoon water basin
  setLivingWaterSource(flow, 11, 10, 0.38);
  setLivingWaterDepth(flow, 11, 10, 0.12);
  setLivingWaterDepth(flow, 12, 10, 0.11);
  setLivingWaterDepth(flow, 13, 10, 0.1);
  setLivingWaterDepth(flow, 13, 9, 0.11);
  setLivingWaterDepth(flow, 14, 9, 0.11);
  setLivingWaterDepth(flow, 13, 12, 0.11);
  setLivingWaterDepth(flow, 14, 12, 0.12);
  setLivingWaterDepth(flow, 12, 12, 0.11);
  setLivingWaterDepth(flow, 12, 13, 0.11);
  // Seed thin active flow films across the cascading rock shelves
  setLivingWaterDepth(flow, 15, 9, 0.04);
  setLivingWaterDepth(flow, 15, 12, 0.04);
  setLivingWaterDepth(flow, 16, 12, 0.04);
  setLivingWaterDepth(flow, 17, 12, 0.05);

  // Prime the lower lagoon basin with realistic calm water depth up to PREVIEW_LAKE_WATER_LEVEL
  for (let z = 9; z <= 18; z += 1) {
    for (let x = 15; x <= 21; x += 1) {
      if (x >= width || z >= height) continue;
      const h = grid.heights[z * width + x];
      if (Number.isFinite(h) && h <= 1.05) {
        const depth = clamp(PREVIEW_LAKE_WATER_LEVEL - h, 0.08, 0.72);
        setLivingWaterDepth(flow, x, z, depth);
      }
    }
  }
  // Shallow tidal channel connecting notch 3 plunge pool to lagoon
  setLivingWaterDepth(flow, 12, 14, 0.05);
  setLivingWaterDepth(flow, 13, 14, 0.32);
  setLivingWaterDepth(flow, 14, 14, 0.42);
}

/**
 * Constrains volcanic vents/lava strictly to the NW volcanic highland zone in preview mode.
 */
export function constrainVolcanismToPreviewZone(
  grid: LivingTerrainGrid,
  volcanism: LivingTectonicVolcanismState,
): void {
  if (!grid || !volcanism) return;
  const zone = PREVIEW_LAYER_ZONES.volcanism;
  const width = volcanism.width;

  const vents: ReadonlyArray<readonly [number, number, number]> = [
    [4, 4, 0.85],
    [6, 6, 0.72],
  ];

  volcanism.magmaPressure01.fill(0);
  volcanism.lavaDepth01.fill(0);
  volcanism.basaltCrust01.fill(0);
  volcanism.lavaScale.fill(0);

  let active = 0;
  for (let i = 0; i < vents.length && active < volcanism.ventCapacity; i += 1) {
    const [vx, vz, rad] = vents[i];
    if (vx < zone.minX || vx > zone.maxX || vz < zone.minZ || vz > zone.maxZ) continue;
    if (vx >= width || vz >= volcanism.height) continue;
    volcanism.ventCellX[active] = vx;
    volcanism.ventCellZ[active] = vz;
    volcanism.ventRadius[active] = rad;
    volcanism.ventActivity01[active] = 0.72;
    volcanism.ventPhase[active] = i * 1.9 + 0.6;
    const idx = vz * width + vx;
    volcanism.magmaPressure01[idx] = 0.78;
    volcanism.basaltCrust01[idx] = 0.68;
    volcanism.lavaDepth01[idx] = 0.48;
    volcanism.lavaScale[idx] = 0.65;
    active += 1;
  }
  volcanism.activeVentCount = active;
}

/**
 * Constrains crystal geodes and mineral clusters strictly to the North-Central crag zone.
 */
export function constrainCrystalGeodesToPreviewZone(
  grid: LivingTerrainGrid,
  crystalGeode: LivingCrystalGeodeState,
): void {
  if (!grid || !crystalGeode) return;
  const zone = PREVIEW_LAYER_ZONES.crystalGeode;
  const width = crystalGeode.width;

  const geodes: ReadonlyArray<readonly [number, number, number]> = [
    [10, 4, 0.78],
    [13, 3, 0.72],
    [12, 5, 0.68],
  ];

  crystalGeode.mineralRichness01.fill(0);
  crystalGeode.crystalGrowth01.fill(0);
  crystalGeode.resonanceCharge01.fill(0);
  crystalGeode.crystalScale.fill(0);

  let active = 0;
  for (let i = 0; i < geodes.length && active < crystalGeode.geodeCapacity; i += 1) {
    const [gx, gz, rad] = geodes[i];
    if (gx < zone.minX || gx > zone.maxX || gz < zone.minZ || gz > zone.maxZ) continue;
    if (gx >= width || gz >= crystalGeode.height) continue;

    crystalGeode.geodeCellX[active] = gx;
    crystalGeode.geodeCellZ[active] = gz;
    crystalGeode.geodeRadius[active] = rad;
    crystalGeode.geodeGlow01[active] = 0.56;
    crystalGeode.geodePhase[active] = i * 2.1 + 0.4;
    crystalGeode.geodeYawRad[active] = i * 1.45 + 0.5;

    for (let oz = -1; oz <= 1; oz += 1) {
      for (let ox = -1; ox <= 1; ox += 1) {
        const nx = gx + ox;
        const nz = gz + oz;
        if (nx < zone.minX || nx > zone.maxX || nz < zone.minZ || nz > zone.maxZ) continue;
        const nIdx = nz * width + nx;
        const falloff = ox === 0 && oz === 0 ? 1.0 : ox === 0 || oz === 0 ? 0.62 : 0.35;
        crystalGeode.mineralRichness01[nIdx] = Math.max(
          crystalGeode.mineralRichness01[nIdx],
          0.72 * falloff,
        );
        crystalGeode.crystalGrowth01[nIdx] = Math.max(
          crystalGeode.crystalGrowth01[nIdx],
          (ox === 0 && oz === 0 ? 0.72 : 0.44) * falloff,
        );
        crystalGeode.resonanceCharge01[nIdx] = Math.max(
          crystalGeode.resonanceCharge01[nIdx],
          0.46 * falloff,
        );
        crystalGeode.crystalScale[nIdx] = 0.34 + crystalGeode.crystalGrowth01[nIdx] * 0.55;
      }
    }
    active += 1;
  }
  crystalGeode.activeGeodeCount = active;
}

/**
 * Constrains Aeolian dunes and yardangs strictly to the dry SW arid terrace.
 */
export function constrainAeolianToPreviewZone(
  grid: LivingTerrainGrid,
  aeolian: LivingAeolianWindState,
  flow: LivingWaterFlowState | null,
): void {
  if (!grid || !aeolian) return;
  const zone = PREVIEW_LAYER_ZONES.aeolian;
  const width = aeolian.width;

  aeolian.duneDepth.fill(0);
  aeolian.scourDepth.fill(0);
  aeolian.duneScale.fill(0);
  aeolian.yardangScale.fill(0);

  const duneSites: ReadonlyArray<readonly [number, number, number]> = [
    [3, 16, 0.34],
    [6, 16, 0.38],
    [4, 18, 0.42],
    [7, 18, 0.36],
    [3, 20, 0.32],
    [6, 20, 0.38],
    [8, 19, 0.3],
  ];

  let seeded = 0;
  let activeDunes = 0;
  for (let i = 0; i < duneSites.length; i += 1) {
    const [dx, dz, depth] = duneSites[i];
    if (!isCellInPreviewZone(dx, dz, 'aeolian', grid, flow)) continue;
    const idx = dz * width + dx;
    aeolian.duneDepth[idx] = depth;
    aeolian.duneScale[idx] = 0.62;
    if (seeded < aeolian.seedDuneCellX.length) {
      aeolian.seedDuneCellX[seeded] = dx;
      aeolian.seedDuneCellZ[seeded] = dz;
      aeolian.seedDuneDepth[seeded] = depth;
      seeded += 1;
    }
    if (activeDunes < aeolian.duneCapacity) {
      aeolian.activeDuneCellX[activeDunes] = dx;
      aeolian.activeDuneCellZ[activeDunes] = dz;
      activeDunes += 1;
    }
  }
  aeolian.seedDuneCount = seeded;
  aeolian.activeDuneCount = activeDunes;

  const yardangSites: ReadonlyArray<readonly [number, number]> = [
    [5, 17],
    [8, 16],
    [5, 20],
  ];
  let activeYardangs = 0;
  for (let i = 0; i < yardangSites.length && activeYardangs < aeolian.yardangCapacity; i += 1) {
    const [yx, yz] = yardangSites[i];
    if (!isCellInPreviewZone(yx, yz, 'aeolian', grid, flow)) continue;
    const idx = yz * width + yx;
    aeolian.scourDepth[idx] = 0.14;
    aeolian.yardangScale[idx] = 0.56;
    aeolian.activeYardangCellX[activeYardangs] = yx;
    aeolian.activeYardangCellZ[activeYardangs] = yz;
    activeYardangs += 1;
  }
  aeolian.activeYardangCount = activeYardangs;
}

/**
 * Constrains Mangrove estuary trees & pneumatophores strictly to the low southern tidal margin.
 */
export function constrainMangrovesToPreviewZone(
  grid: LivingTerrainGrid,
  mangroves: LivingMangroveEstuaryState,
  flow: LivingWaterFlowState | null,
): void {
  if (!grid || !mangroves) return;
  const width = mangroves.width;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (mangroves.height - 1) * cellSize * 0.5;

  const treeSites: ReadonlyArray<readonly [number, number]> = [
    [14, 19],
    [16, 19],
    [18, 19],
    [20, 19],
    [15, 20],
    [17, 20],
    [19, 20],
    [13, 19],
  ];

  mangroves.brackishSilt01.fill(0);
  mangroves.halophyteVitality01.fill(0);
  mangroves.salinitySediment01.fill(0);
  mangroves.treeCellX.fill(-1);
  mangroves.treeCellZ.fill(-1);
  mangroves.pneumatophoreCellX.fill(-1);
  mangroves.pneumatophoreCellZ.fill(-1);

  const minDryElevation = PREVIEW_LAKE_WATER_LEVEL + PREVIEW_FLORA_WATER_CLEARANCE;
  let trees = 0;
  for (let i = 0; i < treeSites.length && trees < mangroves.treeCapacity; i += 1) {
    const [tx, tz] = treeSites[i];
    if (!isCellInPreviewZone(tx, tz, 'mangroveEstuary', grid, flow)) continue;
    const idx = tz * width + tx;
    const cellH = grid.heights[idx];
    const cellDepth = flow && idx < flow.waterDepth.length && Number.isFinite(flow.waterDepth[idx])
      ? flow.waterDepth[idx]
      : 0;
    if (!Number.isFinite(cellH) || cellH <= minDryElevation || cellDepth > 0.005) continue;
    mangroves.treeCellX[trees] = tx;
    mangroves.treeCellZ[trees] = tz;
    mangroves.treeTiltX[trees] = Math.sin(tx * 2.3 + tz) * 0.05;
    mangroves.treeTiltZ[trees] = Math.cos(tz * 2.1 - tx) * 0.05;
    mangroves.treeYawRad[trees] = (tx * 1.618 + tz * 2.718) % (Math.PI * 2);
    mangroves.treeKind[trees] = i % 3;
    mangroves.treeCanopyHeight[trees] = 0.82 + (i % 4) * 0.08;
    mangroves.treeMaturity01[trees] = 0.78;
    mangroves.mangroveScale[trees] = 0.78;
    mangroves.mangroveVelocity[trees] = 0;
    mangroves.brackishSilt01[idx] = 0.58;
    mangroves.halophyteVitality01[idx] = 0.76;
    mangroves.salinitySediment01[idx] = 0.42;
    trees += 1;
  }
  mangroves.activeTreeCount = trees;

  let roots = 0;
  const rootOffsets: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
  ];
  for (let t = 0; t < trees && roots < mangroves.pneumatophoreCapacity; t += 1) {
    const tx = mangroves.treeCellX[t];
    const tz = mangroves.treeCellZ[t];
    for (let o = 0; o < rootOffsets.length && roots < mangroves.pneumatophoreCapacity; o += 1) {
      const px = tx + rootOffsets[o][0];
      const pz = tz + rootOffsets[o][1];
      if (!isCellInPreviewZone(px, pz, 'mangroveEstuary', grid, flow)) continue;
      const pIdx = pz * width + px;
      const pH = grid.heights[pIdx];
      const pDepth = flow && pIdx < flow.waterDepth.length && Number.isFinite(flow.waterDepth[pIdx])
        ? flow.waterDepth[pIdx]
        : 0;
      if (!Number.isFinite(pH) || pH <= minDryElevation || pDepth > 0.005) continue;
      mangroves.pneumatophoreCellX[roots] = px;
      mangroves.pneumatophoreCellZ[roots] = pz;
      mangroves.pneumatophoreHeight[roots] = 0.32 + ((px + pz) % 4) * 0.06;
      mangroves.pneumatophoreTilt[roots] = (((px + pz) % 3) - 1) * 0.05;
      mangroves.pneumatophorePhase[roots] = (px * 1.3 + pz * 2.1) % (Math.PI * 2);
      roots += 1;
    }
  }
  mangroves.activePneumatophoreCount = roots;

  const moteCount = Math.min(mangroves.moteCapacity, trees * 2);
  for (let m = 0; m < moteCount; m += 1) {
    const tIdx = m % Math.max(1, trees);
    const tx = mangroves.treeCellX[tIdx];
    const tz = mangroves.treeCellZ[tIdx];
    const th = tx >= 0 && tz >= 0 ? grid.heights[tz * width + tx] : 0.6;
    mangroves.moteAnchorX[m] = tx * cellSize - halfSpanX;
    mangroves.moteAnchorY[m] = (Number.isFinite(th) ? th : 0.6) + 0.52 + (m % 4) * 0.14;
    mangroves.moteAnchorZ[m] = tz * cellSize - halfSpanZ;
    mangroves.motePhase[m] = (m * 1.25) % (Math.PI * 2);
    mangroves.moteSpeed[m] = 0.68 + (m % 5) * 0.14;
    mangroves.moteOrbitRadius[m] = 0.22 + (m % 4) * 0.07;
    mangroves.moteScale[m] = 0.065 + (m % 3) * 0.02;
  }
  mangroves.activeMoteCount = trees > 0 ? moteCount : 0;
}

/**
 * Constrains Coral Reef clusters, kelp, and plankton strictly to submerged lagoon cells.
 */
export function constrainCoralReefToPreviewZone(
  grid: LivingTerrainGrid,
  coralReef: LivingCoralReefState,
  flow: LivingWaterFlowState | null,
): void {
  if (!grid || !coralReef) return;
  const width = coralReef.width;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (coralReef.height - 1) * cellSize * 0.5;

  coralReef.calcareousCrust01.fill(0);
  coralReef.polypVitality01.fill(0);
  coralReef.clusterCellX.fill(-1);
  coralReef.clusterCellZ.fill(-1);
  coralReef.kelpCellX.fill(-1);
  coralReef.kelpCellZ.fill(-1);

  let clusters = 0;
  let kelp = 0;
  let plankton = 0;

  const zone = PREVIEW_LAYER_ZONES.coralReef;
  for (let z = zone.minZ; z <= zone.maxZ; z += 1) {
    for (let x = zone.minX; x <= zone.maxX; x += 1) {
      if (!isCellInPreviewZone(x, z, 'coralReef', grid, flow)) continue;
      if ((x + z) % 2 !== 0) continue;

      const idx = z * width + x;
      const groundY = Number.isFinite(grid.heights[idx]) ? grid.heights[idx] : 0.35;
      coralReef.calcareousCrust01[idx] = 0.62;
      coralReef.polypVitality01[idx] = 0.68;

      if (clusters < Math.min(18, coralReef.clusterCapacity)) {
        coralReef.clusterCellX[clusters] = x;
        coralReef.clusterCellZ[clusters] = z;
        coralReef.clusterTiltX[clusters] = (((x * 13) % 10) - 5) * 0.015;
        coralReef.clusterTiltZ[clusters] = (((z * 17) % 10) - 5) * 0.015;
        coralReef.clusterYawRad[clusters] = ((x * 47 + z * 31) % 628) * 0.01;
        coralReef.clusterKind[clusters] = clusters % 2;
        coralReef.clusterGlow01[clusters] = 0.48;
        coralReef.clusterMaturity01[clusters] = 0.72;
        coralReef.reefScale[clusters] = 0.68;
        clusters += 1;
      }

      if (kelp < Math.min(14, coralReef.kelpCapacity) && (x * 3 + z) % 3 === 0) {
        coralReef.kelpCellX[kelp] = x;
        coralReef.kelpCellZ[kelp] = z;
        coralReef.kelpFrondHeight[kelp] = 0.68 + ((x + z) % 4) * 0.1;
        coralReef.kelpPhase[kelp] = ((x * 19 + z * 23) % 628) * 0.01;
        coralReef.kelpGlow01[kelp] = 0.42;
        kelp += 1;
      }

      if (plankton < Math.min(14, coralReef.moteCapacity)) {
        coralReef.planktonAnchorX[plankton] = x * cellSize - halfSpanX;
        coralReef.planktonAnchorY[plankton] = groundY + 0.28 + (plankton % 4) * 0.08;
        coralReef.planktonAnchorZ[plankton] = z * cellSize - halfSpanZ;
        coralReef.planktonPhase[plankton] = (plankton * 0.5) % (Math.PI * 2);
        coralReef.planktonSpeed[plankton] = 0.85 + (plankton % 4) * 0.16;
        coralReef.planktonOrbitRadius[plankton] = 0.22 + (plankton % 3) * 0.08;
        coralReef.planktonScale[plankton] = 0.62;
        plankton += 1;
      }
    }
  }

  coralReef.activeClusterCount = clusters;
  coralReef.activeKelpCount = kelp;
  coralReef.activePlanktonCount = plankton;
}

/**
 * Constrains Glacier formations & moraines strictly to the NE alpine massif.
 */
export function constrainGlacierToPreviewZone(
  grid: LivingTerrainGrid,
  glacier: LivingGlacierIcefieldState,
): void {
  if (!grid || !glacier) return;
  const width = glacier.width;
  const cellSize = resolveSafeCellSize(grid);
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (glacier.height - 1) * cellSize * 0.5;

  glacier.iceThickness01.fill(0);
  glacier.firnCompaction01.fill(0);
  glacier.moraineSediment01.fill(0);
  glacier.formationCellX.fill(-1);
  glacier.formationCellZ.fill(-1);
  glacier.moraineCellX.fill(-1);
  glacier.moraineCellZ.fill(-1);

  const formationSites: ReadonlyArray<readonly [number, number]> = [
    [18, 3],
    [20, 4],
    [17, 5],
    [19, 5],
    [18, 6],
  ];

  let formations = 0;
  for (let i = 0; i < formationSites.length && formations < glacier.formationCapacity; i += 1) {
    const [fx, fz] = formationSites[i];
    if (!isCellInPreviewZone(fx, fz, 'glacierIcefield', grid, null)) continue;
    const idx = fz * width + fx;
    glacier.formationCellX[formations] = fx;
    glacier.formationCellZ[formations] = fz;
    glacier.formationTiltX[formations] = (((fx * 7) % 5) - 2) * 0.03;
    glacier.formationTiltZ[formations] = (((fz * 11) % 5) - 2) * 0.03;
    glacier.formationYawRad[formations] = (fx * 1.4 + fz * 2.1) % (Math.PI * 2);
    glacier.formationKind[formations] = i % 3;
    glacier.formationHeight[formations] = 0.78 + (i % 3) * 0.14;
    glacier.formationPurity01[formations] = 0.85;
    glacier.glacierScale[formations] = 0.66;
    glacier.glacierVelocity[formations] = 0;
    glacier.iceThickness01[idx] = 0.84;
    glacier.firnCompaction01[idx] = 0.76;
    formations += 1;
  }
  glacier.activeFormationCount = formations;

  const moraineSites: ReadonlyArray<readonly [number, number]> = [
    [16, 6],
    [17, 7],
    [19, 7],
    [21, 6],
  ];
  let moraines = 0;
  for (let i = 0; i < moraineSites.length && moraines < glacier.moraineCapacity; i += 1) {
    const [mx, mz] = moraineSites[i];
    if (mx >= width || mz >= glacier.height) continue;
    const idx = mz * width + mx;
    glacier.moraineCellX[moraines] = mx;
    glacier.moraineCellZ[moraines] = mz;
    glacier.moraineScale[moraines] = 0.56;
    glacier.moraineYawRad[moraines] = i * 1.7 + 0.4;
    glacier.moraineTilt[moraines] = (i % 2 === 0 ? 1 : -1) * 0.05;
    glacier.moraineSediment01[idx] = 0.65;
    moraines += 1;
  }
  glacier.activeMoraineCount = moraines;

  const moteCount = Math.min(glacier.moteCapacity, formations * 2);
  for (let m = 0; m < moteCount; m += 1) {
    const fIdx = m % Math.max(1, formations);
    const fx = glacier.formationCellX[fIdx];
    const fz = glacier.formationCellZ[fIdx];
    const fh = fx >= 0 && fz >= 0 ? grid.heights[fz * width + fx] : 5.5;
    glacier.moteAnchorX[m] = fx * cellSize - halfSpanX;
    glacier.moteAnchorY[m] = (Number.isFinite(fh) ? fh : 5.5) + 0.6 + (m % 3) * 0.22;
    glacier.moteAnchorZ[m] = fz * cellSize - halfSpanZ;
    glacier.motePhase[m] = (m * 1.1) % (Math.PI * 2);
    glacier.moteSpeed[m] = 0.75 + (m % 4) * 0.15;
    glacier.moteDriftRadius[m] = 0.28 + (m % 3) * 0.1;
    glacier.moteScale[m] = 0.07 + (m % 3) * 0.02;
  }
  glacier.activeMoteCount = formations > 0 ? moteCount : 0;
}

/**
 * Constrains Geothermal vents strictly to the West-Central warm rocky shelf.
 */
export function constrainGeothermalToPreviewZone(
  grid: LivingTerrainGrid,
  geothermal: LivingGeothermalVentsState,
  flow: LivingWaterFlowState | null,
): void {
  if (!grid || !geothermal) return;
  const width = geothermal.width;

  const ventSites: ReadonlyArray<readonly [number, number]> = [
    [4, 10],
    [6, 12],
  ];

  geothermal.heatField01.fill(0);
  geothermal.mineralCrust01.fill(0);

  let vents = 0;
  for (let i = 0; i < ventSites.length && vents < geothermal.ventCapacity; i += 1) {
    const [vx, vz] = ventSites[i];
    if (!isCellInPreviewZone(vx, vz, 'geothermal', grid, flow)) continue;
    const idx = vz * width + vx;
    geothermal.ventCellX[vents] = vx;
    geothermal.ventCellZ[vents] = vz;
    geothermal.ventHeatOutput01[vents] = 0.78;
    geothermal.ventRimScale[vents] = 0.64;
    geothermal.ventPhase[vents] = i * 2.2 + 0.5;
    geothermal.heatField01[idx] = 0.82;
    geothermal.mineralCrust01[idx] = 0.72;
    vents += 1;
  }
  geothermal.activeVentCount = vents;

  let chimneys = 0;
  for (let v = 0; v < vents && chimneys < geothermal.chimneyCapacity; v += 1) {
    const vx = geothermal.ventCellX[v];
    const vz = geothermal.ventCellZ[v];
    for (let c = 0; c < 2 && chimneys < geothermal.chimneyCapacity; c += 1) {
      geothermal.chimneyCellX[chimneys] = vx;
      geothermal.chimneyCellZ[chimneys] = vz;
      geothermal.chimneyOffsetX[chimneys] = (c === 0 ? 0.24 : -0.22);
      geothermal.chimneyOffsetZ[chimneys] = (c === 0 ? -0.18 : 0.22);
      geothermal.chimneyScale[chimneys] = 0.58;
      geothermal.chimneySeed[chimneys] = 0.35 + c * 0.35;
      chimneys += 1;
    }
  }
  geothermal.activeChimneyCount = chimneys;
}
