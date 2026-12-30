import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import { gridToWorldCoords } from './livingTerrainMeshEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSoilMoistureState } from './livingSoilMoistureEngine';
import type { LivingAtmosphereState } from './livingAtmosphereLightingEngine';
import type { LivingDayNightPaletteState } from './livingDayNightPaletteEngine';
import type { LivingSpringPlacementState } from './livingSpringPlacementEngine';
import type { LivingSettlementWindowsState } from './livingSettlementWindowsEngine';
import type { LivingBioluminescentFloraState } from './livingBioluminescentFloraEngine';
import type { LivingCrystalGeodeState } from './livingCrystalGeodeEngine';
import type { LivingTectonicVolcanismState } from './livingTectonicVolcanismEngine';

export const LIVING_VALLEY_MIST_GLOW_SCHEMA_VERSION = 2 as const;

export const MAX_VALLEY_MIST_BANKS = 28;
export const MAX_SELECTIVE_GLOW_HALOS = 40;
export const MAX_VALLEY_MIST_DELTA_SEC = 0.25;

export const GLOW_HALO_KIND_SPRING = 0 as const;
export const GLOW_HALO_KIND_WATERFALL = 1 as const;
export const GLOW_HALO_KIND_HEARTH = 2 as const;
export const GLOW_HALO_KIND_BIOME = 3 as const;

export type SelectiveGlowHaloKind =
  | typeof GLOW_HALO_KIND_SPRING
  | typeof GLOW_HALO_KIND_WATERFALL
  | typeof GLOW_HALO_KIND_HEARTH
  | typeof GLOW_HALO_KIND_BIOME;

export type ValleyMistPresetId =
  | 'gentle_valley'
  | 'dawn_veil'
  | 'nocturne_bloom'
  | 'crisp_clear';

export const VALLEY_MIST_PRESET_ORDER: readonly ValleyMistPresetId[] = [
  'gentle_valley',
  'dawn_veil',
  'nocturne_bloom',
  'crisp_clear',
] as const;

export interface ValleyMistPresetSpec {
  readonly id: ValleyMistPresetId;
  readonly labelFa: string;
  readonly mistDensity01: number;
  readonly selectiveGlowIntensity01: number;
  readonly fogTightness01: number;
}

export const VALLEY_MIST_PRESETS: Readonly<Record<ValleyMistPresetId, ValleyMistPresetSpec>> = {
  gentle_valley: {
    id: 'gentle_valley',
    labelFa: 'مه ملایم دره',
    mistDensity01: 0.58,
    selectiveGlowIntensity01: 0.78,
    fogTightness01: 0.42,
  },
  dawn_veil: {
    id: 'dawn_veil',
    labelFa: 'پرده سحرگاهی',
    mistDensity01: 0.86,
    selectiveGlowIntensity01: 0.68,
    fogTightness01: 0.68,
  },
  nocturne_bloom: {
    id: 'nocturne_bloom',
    labelFa: 'درخشش شبانه',
    mistDensity01: 0.52,
    selectiveGlowIntensity01: 1.0,
    fogTightness01: 0.38,
  },
  crisp_clear: {
    id: 'crisp_clear',
    labelFa: 'افق شفاف',
    mistDensity01: 0.18,
    selectiveGlowIntensity01: 0.42,
    fogTightness01: 0.1,
  },
};

export interface LivingValleyMistAndGlowState {
  readonly width: number;
  readonly height: number;
  readonly mistCapacity: number;
  readonly haloCapacity: number;

  enabled: boolean;
  mistEnabled: boolean;
  selectiveGlowEnabled: boolean;
  presetId: ValleyMistPresetId;
  mistDensity01: number;
  selectiveGlowIntensity01: number;

  // Horizon-matched linear fog calibration
  horizonMistRgb: [number, number, number];
  baseFogNear: number;
  baseFogFar: number;
  calibratedFogNear: number;
  calibratedFogFar: number;

  // Pre-allocated valley mist banks (low basins, riverbeds, waterfall plunge pools)
  mistCellX: Int32Array;
  mistCellZ: Int32Array;
  mistWorldX: Float32Array;
  mistBaseY: Float32Array;
  mistWorldZ: Float32Array;
  mistBaseScaleX: Float32Array;
  mistBaseScaleY: Float32Array;
  mistBaseOpacity: Float32Array;
  mistBasinWeight01: Float32Array;
  mistPhase: Float32Array;
  mistDriftSpeed: Float32Array;
  mistDriftRadius: Float32Array;
  mistComputedX: Float32Array;
  mistComputedY: Float32Array;
  mistComputedZ: Float32Array;
  mistComputedScaleX: Float32Array;
  mistComputedScaleY: Float32Array;
  mistComputedOpacity: Float32Array;
  mistComputedRotation: Float32Array;
  mistComputedRgb: Float32Array;
  activeMistBankCount: number;

  // Pre-allocated selective glow sprite halos (post-processing replacement)
  haloKind: Uint8Array;
  haloAnchorX: Float32Array;
  haloAnchorY: Float32Array;
  haloAnchorZ: Float32Array;
  haloBaseScale: Float32Array;
  haloBaseAlpha: Float32Array;
  haloPhase: Float32Array;
  haloBaseRgb: Float32Array;
  haloComputedX: Float32Array;
  haloComputedY: Float32Array;
  haloComputedZ: Float32Array;
  haloComputedScale: Float32Array;
  haloComputedOpacity: Float32Array;
  haloComputedRgb: Float32Array;
  activeGlowHaloCount: number;

  // Live metrics
  effectiveMistOpacity01: number;
  effectiveGlowStrength01: number;
  springHaloCount: number;
  waterfallHaloCount: number;
  hearthHaloCount: number;
  biomeHaloCount: number;
  elapsedTime: number;
  tick: number;
}

export interface CreateLivingValleyMistAndGlowOptions {
  enabled?: boolean;
  mistEnabled?: boolean;
  selectiveGlowEnabled?: boolean;
  presetId?: ValleyMistPresetId;
  mistDensity01?: number;
  selectiveGlowIntensity01?: number;
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  dayNight?: LivingDayNightPaletteState | null;
  settlementWindows?: LivingSettlementWindowsState | null;
  placementState?: LivingSpringPlacementState | null;
  bioluminescentFlora?: LivingBioluminescentFloraState | null;
  crystalGeode?: LivingCrystalGeodeState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  waterLevel?: number;
}

export interface StepLivingValleyMistAndGlowOptions {
  flow?: LivingWaterFlowState | null;
  moisture?: LivingSoilMoistureState | null;
  atmosphere?: LivingAtmosphereState | null;
  dayNight?: LivingDayNightPaletteState | null;
  settlementWindows?: LivingSettlementWindowsState | null;
  placementState?: LivingSpringPlacementState | null;
  bioluminescentFlora?: LivingBioluminescentFloraState | null;
  crystalGeode?: LivingCrystalGeodeState | null;
  volcanism?: LivingTectonicVolcanismState | null;
  waterLevel?: number;
  applyToAtmosphereFog?: boolean;
  prefersReducedMotion?: boolean;
  immediate?: boolean;
}

export interface LivingValleyMistAndGlowSummary {
  readonly enabled: boolean;
  readonly mistEnabled: boolean;
  readonly selectiveGlowEnabled: boolean;
  readonly presetId: ValleyMistPresetId;
  readonly presetLabelFa: string;
  readonly mistDensityPercent: number;
  readonly selectiveGlowPercent: number;
  readonly activeMistBankCount: number;
  readonly activeGlowHaloCount: number;
  readonly springHaloCount: number;
  readonly waterfallHaloCount: number;
  readonly hearthHaloCount: number;
  readonly horizonFogNear: number;
  readonly horizonFogFar: number;
  readonly statusFa: string;
}

export interface ValleyMistAndGlowSnapshotV2 {
  readonly schemaVersion: 2;
  readonly enabled: boolean;
  readonly mistEnabled: boolean;
  readonly selectiveGlowEnabled: boolean;
  readonly presetId: ValleyMistPresetId;
  readonly mistDensity01: number;
  readonly selectiveGlowIntensity01: number;
}

export interface DisposableGpuResource {
  dispose(): void;
}

interface ValleyCandidate {
  cellX: number;
  cellZ: number;
  score: number;
  height: number;
  waterDepth: number;
  basinWeight: number;
  isPlunge: boolean;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitize01(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
}

function sanitizePositive(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function hash01(a: number, b: number, salt: number): number {
  let h = (a * 374761393 + b * 668265263 + salt * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

export function isValleyMistPresetId(value: unknown): value is ValleyMistPresetId {
  return (
    value === 'gentle_valley' ||
    value === 'dawn_veil' ||
    value === 'nocturne_bloom' ||
    value === 'crisp_clear'
  );
}

export function sanitizeValleyMistPresetId(
  value: unknown,
  fallback: ValleyMistPresetId = 'gentle_valley',
): ValleyMistPresetId {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (isValleyMistPresetId(normalized)) {
      return normalized;
    }
  }
  return fallback;
}

function populateValleyMistBanks(
  grid: LivingTerrainGrid,
  state: LivingValleyMistAndGlowState,
  flow: LivingWaterFlowState | null | undefined,
  moisture: LivingSoilMoistureState | null | undefined,
  waterLevel: number,
): void {
  state.activeMistBankCount = 0;
  if (!grid || grid.width <= 2 || grid.height <= 2 || !grid.heights) return;

  const w = grid.width;
  const h = grid.height;
  const heights = grid.heights;
  const slopes = grid.slopes;

  let minH = Number.POSITIVE_INFINITY;
  let maxH = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < w * h; i += 1) {
    const elev = heights[i];
    if (!Number.isFinite(elev)) continue;
    if (elev < minH) minH = elev;
    if (elev > maxH) maxH = elev;
  }
  if (!Number.isFinite(minH) || !Number.isFinite(maxH)) return;
  const heightSpan = Math.max(0.5, maxH - minH);

  const candidates: ValleyCandidate[] = [];
  for (let z = 1; z < h - 1; z += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = z * w + x;
      const elev = heights[idx];
      if (!Number.isFinite(elev)) continue;

      const avgNeighbor =
        (heights[idx - 1] +
          heights[idx + 1] +
          heights[idx - w] +
          heights[idx + w]) *
        0.25;
      const hollowDepth = Math.max(0, avgNeighbor - elev);
      const lowness01 = clamp(1 - (elev - minH) / (heightSpan * 0.62), 0, 1);

      const waterDepth =
        flow && flow.waterDepth && idx < flow.waterDepth.length && Number.isFinite(flow.waterDepth[idx])
          ? Math.max(0, flow.waterDepth[idx])
          : 0;
      const wet01 =
        moisture && moisture.moisture && idx < moisture.moisture.length && Number.isFinite(moisture.moisture[idx])
          ? clamp(moisture.moisture[idx], 0, 1)
          : 0;
      const slope =
        slopes && idx < slopes.length && Number.isFinite(slopes[idx]) ? Math.max(0, slopes[idx]) : 0;

      // Waterfall plunge or damp river hollow scores highest
      const isPlunge = waterDepth > 0.04 && hollowDepth > 0.12;
      const basinWeight = clamp(
        lowness01 * 0.55 + Math.min(1, hollowDepth * 0.6) * 0.45 + Math.min(0.4, waterDepth * 0.65),
        0,
        1,
      );

      const score =
        lowness01 * 0.45 +
        Math.min(1, hollowDepth * 0.75) * 0.42 +
        Math.min(0.8, waterDepth * 0.9) * 0.35 +
        wet01 * 0.25 +
        (isPlunge ? 0.45 : 0) -
        Math.max(0, slope - 1.1) * 0.12;

      if (score > 0.34) {
        candidates.push({
          cellX: x,
          cellZ: z,
          score,
          height: elev,
          waterDepth,
          basinWeight,
          isPlunge,
        });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.cellZ - b.cellZ || a.cellX - b.cellX);

  const cellSize = sanitizePositive(grid.cellSize, 1.15);
  const minCellSpacingSq = 2.6;
  let count = 0;

  for (let i = 0; i < candidates.length && count < state.mistCapacity; i += 1) {
    const c = candidates[i];
    let tooClose = false;
    for (let j = 0; j < count; j += 1) {
      const dx = c.cellX - state.mistCellX[j];
      const dz = c.cellZ - state.mistCellZ[j];
      if (dx * dx + dz * dz < minCellSpacingSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const coords = gridToWorldCoords(grid, c.cellX, c.cellZ);
    const r1 = hash01(c.cellX, c.cellZ, 11);
    const r2 = hash01(c.cellX, c.cellZ, 29);
    const surfaceBase = Math.max(c.height, c.waterDepth > 0.02 ? Math.max(waterLevel, c.height + c.waterDepth) : c.height);

    state.mistCellX[count] = c.cellX;
    state.mistCellZ[count] = c.cellZ;
    state.mistWorldX[count] = coords.worldX + (r1 - 0.5) * cellSize * 0.35;
    state.mistBaseY[count] = surfaceBase + 0.44 + c.basinWeight * 0.22;
    state.mistWorldZ[count] = coords.worldZ + (r2 - 0.5) * cellSize * 0.35;
    state.mistBaseScaleX[count] = cellSize * (c.isPlunge ? 3.2 : 2.8 + r1 * 1.45);
    state.mistBaseScaleY[count] = cellSize * (c.isPlunge ? 1.55 : 1.15 + r2 * 0.55);
    state.mistBaseOpacity[count] = clamp(0.16 + c.basinWeight * 0.16 + (c.isPlunge ? 0.08 : 0), 0.14, 0.38);
    state.mistBasinWeight01[count] = c.basinWeight;
    state.mistPhase[count] = r1 * Math.PI * 2;
    state.mistDriftSpeed[count] = 0.14 + r2 * 0.18;
    state.mistDriftRadius[count] = cellSize * (0.28 + r1 * 0.35);

    // Initialize computed arrays to finite baseline immediately
    state.mistComputedX[count] = state.mistWorldX[count];
    state.mistComputedY[count] = state.mistBaseY[count];
    state.mistComputedZ[count] = state.mistWorldZ[count];
    state.mistComputedScaleX[count] = state.mistBaseScaleX[count];
    state.mistComputedScaleY[count] = state.mistBaseScaleY[count];
    state.mistComputedOpacity[count] = 0;
    state.mistComputedRotation[count] = (r1 - 0.5) * 0.24;
    state.mistComputedRgb[count * 3] = state.horizonMistRgb[0];
    state.mistComputedRgb[count * 3 + 1] = state.horizonMistRgb[1];
    state.mistComputedRgb[count * 3 + 2] = state.horizonMistRgb[2];

    count += 1;
  }

  state.activeMistBankCount = count;
}

function gatherSelectiveGlowHalosInPlace(
  grid: LivingTerrainGrid,
  state: LivingValleyMistAndGlowState,
  options: StepLivingValleyMistAndGlowOptions,
): void {
  let count = 0;
  let springCount = 0;
  let waterfallCount = 0;
  let hearthCount = 0;
  let biomeCount = 0;

  const capacity = state.haloCapacity;
  const heights = grid.heights;
  const w = grid.width;
  const h = grid.height;
  const cellSize = sanitizePositive(grid.cellSize, 1.15);

  const dayNight = options.dayNight;
  const atmosphere = options.atmosphere;
  const nightFactor01 = dayNight
    ? clamp(
        dayNight.palette.windowWarmGlow01 * 0.65 + dayNight.palette.starVisibility01 * 0.35,
        0,
        1,
      )
    : atmosphere
      ? clamp(atmosphere.fireflyGlow01 * 0.8 + (atmosphere.springGlowIntensity - 0.4) * 0.5, 0, 1)
      : 0.45;

  // 1. Mountain springs -> luminous turquoise-cyan sprite halos (always visible, amplified at dusk/night)
  const placementState = options.placementState;
  if (placementState && Array.isArray(placementState.springs)) {
    const springBoost = 0.58 + nightFactor01 * 0.42;
    for (let i = 0; i < placementState.springs.length && count < capacity; i += 1) {
      const spring = placementState.springs[i];
      if (!spring || !Number.isFinite(spring.x) || !Number.isFinite(spring.z)) continue;
      const sx = Math.trunc(clamp(spring.x, 0, w - 1));
      const sz = Math.trunc(clamp(spring.z, 0, h - 1));
      const elev = heights[sz * w + sx];
      const world = gridToWorldCoords(grid, sx, sz);

      state.haloKind[count] = GLOW_HALO_KIND_SPRING;
      state.haloAnchorX[count] = world.worldX;
      state.haloAnchorY[count] = (Number.isFinite(elev) ? elev : 2) + 0.55;
      state.haloAnchorZ[count] = world.worldZ;
      state.haloBaseScale[count] = cellSize * 2.15;
      state.haloBaseAlpha[count] = clamp(0.46 * springBoost, 0.16, 0.72);
      state.haloPhase[count] = (i * 1.37) % (Math.PI * 2);
      state.haloBaseRgb[count * 3] = 0.38;
      state.haloBaseRgb[count * 3 + 1] = 0.94;
      state.haloBaseRgb[count * 3 + 2] = 0.92;
      count += 1;
      springCount += 1;
    }
  }

  // 2. Waterfall plunge / lagoon mist glints (top 3 high-mist plunge banks)
  for (let i = 0; i < state.activeMistBankCount && waterfallCount < 4 && count < capacity; i += 1) {
    if (state.mistBasinWeight01[i] < 0.66) continue;
    state.haloKind[count] = GLOW_HALO_KIND_WATERFALL;
    state.haloAnchorX[count] = state.mistWorldX[i];
    state.haloAnchorY[count] = state.mistBaseY[i] + 0.18;
    state.haloAnchorZ[count] = state.mistWorldZ[i];
    state.haloBaseScale[count] = cellSize * 2.4;
    state.haloBaseAlpha[count] = 0.22 + nightFactor01 * 0.18;
    state.haloPhase[count] = state.mistPhase[i] + 0.8;
    state.haloBaseRgb[count * 3] = 0.64;
    state.haloBaseRgb[count * 3 + 1] = 0.94;
    state.haloBaseRgb[count * 3 + 2] = 1.0;
    count += 1;
    waterfallCount += 1;
  }

  // 3. Lit settlement halls & red-roofed cottages -> warm orange-amber window/hearth halos
  const settlement = options.settlementWindows;
  if (settlement && settlement.enabled && settlement.activeBuildingCount > 0) {
    const windowGlow = clamp(
      Math.max(settlement.averageWindowGlow01, settlement.masterDuskGlow01 * 0.85),
      0,
      1,
    );
    if (windowGlow > 0.05) {
      for (let b = 0; b < settlement.activeBuildingCount && count < capacity; b += 1) {
        const bx = settlement.buildingWorldX[b];
        const by = settlement.buildingWorldY[b];
        const bz = settlement.buildingWorldZ[b];
        if (!Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bz)) continue;
        const isHall = settlement.buildingKind[b] === 1;
        const bScale = Number.isFinite(settlement.buildingScale[b]) ? settlement.buildingScale[b] : 1;

        state.haloKind[count] = GLOW_HALO_KIND_HEARTH;
        state.haloAnchorX[count] = bx;
        state.haloAnchorY[count] = by + (isHall ? 0.56 : 0.36) * bScale;
        state.haloAnchorZ[count] = bz;
        state.haloBaseScale[count] = (isHall ? 2.45 : 1.55) * Math.max(0.7, bScale);
        state.haloBaseAlpha[count] = clamp(windowGlow * (isHall ? 0.58 : 0.42), 0, 0.72);
        state.haloPhase[count] = ((b + 1) * 0.91) % (Math.PI * 2);
        state.haloBaseRgb[count * 3] = 1.0;
        state.haloBaseRgb[count * 3 + 1] = 0.61;
        state.haloBaseRgb[count * 3 + 2] = 0.22;
        count += 1;
        hearthCount += 1;
      }
    }
  }

  // 4. Optional active biome focal beacons (bioluminescent lanterns, crystal geodes, active volcanoes)
  const bio = options.bioluminescentFlora;
  if (bio && bio.enabled && bio.activeLanternCount > 0) {
    const bioStrength = 0.25 + nightFactor01 * 0.75;
    for (let i = 0; i < bio.activeLanternCount && biomeCount < 6 && count < capacity; i += 1) {
      const cx = bio.lanternCellX[i];
      const cz = bio.lanternCellZ[i];
      if (cx < 0 || cx >= w || cz < 0 || cz >= h) continue;
      const world = gridToWorldCoords(grid, cx, cz);
      const elev = heights[cz * w + cx];
      state.haloKind[count] = GLOW_HALO_KIND_BIOME;
      state.haloAnchorX[count] = world.worldX;
      state.haloAnchorY[count] = (Number.isFinite(elev) ? elev : 1.5) + 0.45;
      state.haloAnchorZ[count] = world.worldZ;
      state.haloBaseScale[count] = cellSize * 1.45;
      state.haloBaseAlpha[count] = clamp(0.32 * bioStrength, 0.08, 0.45);
      state.haloPhase[count] = Number.isFinite(bio.lanternPhase[i]) ? bio.lanternPhase[i] : i;
      state.haloBaseRgb[count * 3] = 0.24;
      state.haloBaseRgb[count * 3 + 1] = 0.95;
      state.haloBaseRgb[count * 3 + 2] = 0.82;
      count += 1;
      biomeCount += 1;
    }
  }

  const crystal = options.crystalGeode;
  if (crystal && crystal.enabled && crystal.activeGeodeCount > 0) {
    for (let i = 0; i < crystal.activeGeodeCount && biomeCount < 9 && count < capacity; i += 1) {
      const cx = crystal.geodeCellX[i];
      const cz = crystal.geodeCellZ[i];
      if (cx < 0 || cx >= w || cz < 0 || cz >= h) continue;
      const world = gridToWorldCoords(grid, cx, cz);
      const elev = heights[cz * w + cx];
      state.haloKind[count] = GLOW_HALO_KIND_BIOME;
      state.haloAnchorX[count] = world.worldX;
      state.haloAnchorY[count] = (Number.isFinite(elev) ? elev : 2) + 0.5;
      state.haloAnchorZ[count] = world.worldZ;
      state.haloBaseScale[count] = cellSize * 1.6;
      state.haloBaseAlpha[count] = 0.26 + nightFactor01 * 0.22;
      state.haloPhase[count] = Number.isFinite(crystal.geodePhase[i]) ? crystal.geodePhase[i] : i;
      state.haloBaseRgb[count * 3] = 0.72;
      state.haloBaseRgb[count * 3 + 1] = 0.56;
      state.haloBaseRgb[count * 3 + 2] = 1.0;
      count += 1;
      biomeCount += 1;
    }
  }

  const volcanism = options.volcanism;
  if (volcanism && volcanism.enabled && volcanism.activeVentCount > 0) {
    for (let i = 0; i < volcanism.activeVentCount && biomeCount < 12 && count < capacity; i += 1) {
      const cx = volcanism.ventCellX[i];
      const cz = volcanism.ventCellZ[i];
      if (cx < 0 || cx >= w || cz < 0 || cz >= h) continue;
      const world = gridToWorldCoords(grid, cx, cz);
      const elev = heights[cz * w + cx];
      state.haloKind[count] = GLOW_HALO_KIND_BIOME;
      state.haloAnchorX[count] = world.worldX;
      state.haloAnchorY[count] = (Number.isFinite(elev) ? elev : 3) + 0.7;
      state.haloAnchorZ[count] = world.worldZ;
      state.haloBaseScale[count] = cellSize * 2.1;
      state.haloBaseAlpha[count] = 0.34 + nightFactor01 * 0.24;
      state.haloPhase[count] = Number.isFinite(volcanism.ventPhase[i]) ? volcanism.ventPhase[i] : i;
      state.haloBaseRgb[count * 3] = 1.0;
      state.haloBaseRgb[count * 3 + 1] = 0.42;
      state.haloBaseRgb[count * 3 + 2] = 0.16;
      count += 1;
      biomeCount += 1;
    }
  }

  state.activeGlowHaloCount = count;
  state.springHaloCount = springCount;
  state.waterfallHaloCount = waterfallCount;
  state.hearthHaloCount = hearthCount;
  state.biomeHaloCount = biomeCount;
}

function updateHorizonFogCalibrationInPlace(
  state: LivingValleyMistAndGlowState,
  options: StepLivingValleyMistAndGlowOptions,
): void {
  const dayNight = options.dayNight;
  const atmosphere = options.atmosphere;

  const fogRgb = dayNight
    ? dayNight.palette.fogRgb
    : atmosphere
      ? atmosphere.fogRgb
      : ([0.18, 0.22, 0.24] as const);
  const skyRgb = dayNight
    ? dayNight.palette.skyRgb
    : atmosphere
      ? atmosphere.skyRgb
      : fogRgb;

  const rawNear = dayNight
    ? dayNight.palette.fogNear
    : atmosphere && Number.isFinite(atmosphere.fogNear)
      ? atmosphere.fogNear
      : 20;
  const rawFar = dayNight
    ? dayNight.palette.fogFar
    : atmosphere && Number.isFinite(atmosphere.fogFar)
      ? atmosphere.fogFar
      : 48;

  const safeNear = clamp(rawNear, 8, 60);
  const safeFar = Math.max(safeNear + 12, clamp(rawFar, 22, 95));

  state.baseFogNear = safeNear;
  state.baseFogFar = safeFar;

  // Match horizon exactly (92% fogRgb + 8% skyRgb for aerial depth without seam)
  state.horizonMistRgb[0] = clamp(fogRgb[0] * 0.92 + skyRgb[0] * 0.08, 0, 1);
  state.horizonMistRgb[1] = clamp(fogRgb[1] * 0.92 + skyRgb[1] * 0.08, 0, 1);
  state.horizonMistRgb[2] = clamp(fogRgb[2] * 0.92 + skyRgb[2] * 0.08, 0, 1);

  if (state.enabled && state.mistEnabled) {
    const presetTightness = VALLEY_MIST_PRESETS[state.presetId].fogTightness01;
    const density = state.mistDensity01;
    const nearPull = density * (0.14 + presetTightness * 0.14);
    const farPull = density * (0.1 + presetTightness * 0.1);
    const calibratedNear = clamp(safeNear * (1 - nearPull), 9, 48);
    const calibratedFar = Math.max(calibratedNear + 12, safeFar * (1 - farPull));
    state.calibratedFogNear = calibratedNear;
    state.calibratedFogFar = calibratedFar;
  } else {
    state.calibratedFogNear = safeNear;
    state.calibratedFogFar = safeFar;
  }

  if (options.applyToAtmosphereFog && atmosphere) {
    atmosphere.fogNear = state.calibratedFogNear;
    atmosphere.fogFar = state.calibratedFogFar;
  }
}

function evaluateComputedTransformsInPlace(
  grid: LivingTerrainGrid,
  state: LivingValleyMistAndGlowState,
  options: StepLivingValleyMistAndGlowOptions,
): void {
  const reducedMotion = Boolean(options.prefersReducedMotion);
  const immediateSnap = reducedMotion || Boolean(options.immediate);
  const t = reducedMotion ? 0 : state.elapsedTime;
  const heights = grid.heights;
  const flow = options.flow;
  const waterLevel =
    typeof options.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : 1.12;
  const w = grid.width;
  const h = grid.height;

  // Time-of-day valley mist modulation: lingers deepest in twilight/night/dawn, lifts slightly at noon
  const dayNight = options.dayNight;
  const diurnalMistBoost = dayNight
    ? 0.72 + dayNight.palette.windowWarmGlow01 * 0.28 + dayNight.palette.snowFactor01 * 0.12
    : 0.9;

  const mistActive = state.enabled && state.mistEnabled;
  const glowActive = state.enabled && state.selectiveGlowEnabled;

  let totalMistOpacity = 0;
  for (let i = 0; i < state.activeMistBankCount; i += 1) {
    const cx = state.mistCellX[i];
    const cz = state.mistCellZ[i];
    if (cx >= 0 && cx < w && cz >= 0 && cz < h) {
      const idx = cz * w + cx;
      const elev = heights[idx];
      if (Number.isFinite(elev)) {
        const wd =
          flow && flow.waterDepth && idx < flow.waterDepth.length && Number.isFinite(flow.waterDepth[idx])
            ? Math.max(0, flow.waterDepth[idx])
            : 0;
        const surfaceBase =
          wd > 0.02 ? Math.max(elev + wd, waterLevel) : elev;
        const targetBaseY = surfaceBase + 0.44 + state.mistBasinWeight01[i] * 0.22;
        state.mistBaseY[i] = immediateSnap
          ? targetBaseY
          : state.mistBaseY[i] * 0.88 + targetBaseY * 0.12;
      }
    }

    const phase = state.mistPhase[i] + t * state.mistDriftSpeed[i];
    const driftX = reducedMotion ? 0 : Math.cos(phase) * state.mistDriftRadius[i];
    const driftZ = reducedMotion ? 0 : Math.sin(phase * 0.85) * state.mistDriftRadius[i] * 0.75;
    const breath = reducedMotion ? 1 : 0.93 + 0.07 * Math.sin(phase * 1.15);

    state.mistComputedX[i] = state.mistWorldX[i] + driftX;
    state.mistComputedY[i] = state.mistBaseY[i] + (reducedMotion ? 0 : Math.sin(phase * 0.7) * 0.08);
    state.mistComputedZ[i] = state.mistWorldZ[i] + driftZ;
    state.mistComputedScaleX[i] = state.mistBaseScaleX[i] * (0.85 + state.mistDensity01 * 0.35) * breath;
    state.mistComputedScaleY[i] = state.mistBaseScaleY[i] * (0.88 + state.mistDensity01 * 0.28);
    state.mistComputedRotation[i] = reducedMotion ? 0 : Math.sin(phase * 0.45) * 0.16;

    const op = mistActive
      ? clamp(state.mistBaseOpacity[i] * state.mistDensity01 * diurnalMistBoost * 1.35, 0, 0.56)
      : 0;
    state.mistComputedOpacity[i] = op;
    totalMistOpacity += op;

    // Slight cool valley depth tint blended directly into horizon color
    state.mistComputedRgb[i * 3] = clamp(state.horizonMistRgb[0] * 0.96 + 0.03, 0, 1);
    state.mistComputedRgb[i * 3 + 1] = clamp(state.horizonMistRgb[1] * 0.98 + 0.035, 0, 1);
    state.mistComputedRgb[i * 3 + 2] = clamp(state.horizonMistRgb[2] + 0.04, 0, 1);
  }
  state.effectiveMistOpacity01 =
    state.activeMistBankCount > 0 ? clamp(totalMistOpacity / state.activeMistBankCount, 0, 1) : 0;

  let totalGlowOpacity = 0;
  for (let i = 0; i < state.activeGlowHaloCount; i += 1) {
    const phase = state.haloPhase[i] + t * 1.35;
    const pulse = reducedMotion ? 1 : 0.9 + 0.1 * Math.sin(phase);
    const scalePulse = reducedMotion ? 1 : 0.95 + 0.08 * Math.cos(phase * 0.85);

    state.haloComputedX[i] = state.haloAnchorX[i];
    state.haloComputedY[i] = state.haloAnchorY[i] + (reducedMotion ? 0 : Math.sin(phase * 0.6) * 0.04);
    state.haloComputedZ[i] = state.haloAnchorZ[i];
    state.haloComputedScale[i] =
      state.haloBaseScale[i] * (0.72 + state.selectiveGlowIntensity01 * 0.48) * scalePulse;

    const op = glowActive
      ? clamp(state.haloBaseAlpha[i] * state.selectiveGlowIntensity01 * pulse, 0, 0.85)
      : 0;
    state.haloComputedOpacity[i] = op;
    totalGlowOpacity += op;

    state.haloComputedRgb[i * 3] = state.haloBaseRgb[i * 3];
    state.haloComputedRgb[i * 3 + 1] = state.haloBaseRgb[i * 3 + 1];
    state.haloComputedRgb[i * 3 + 2] = state.haloBaseRgb[i * 3 + 2];
  }
  state.effectiveGlowStrength01 =
    state.activeGlowHaloCount > 0 ? clamp(totalGlowOpacity / state.activeGlowHaloCount, 0, 1) : 0;
}

export function createLivingValleyMistAndGlowState(
  grid: LivingTerrainGrid,
  options: CreateLivingValleyMistAndGlowOptions = {},
): LivingValleyMistAndGlowState {
  const presetId = sanitizeValleyMistPresetId(options.presetId, 'gentle_valley');
  const preset = VALLEY_MIST_PRESETS[presetId];

  const state: LivingValleyMistAndGlowState = {
    width: grid?.width ?? 0,
    height: grid?.height ?? 0,
    mistCapacity: MAX_VALLEY_MIST_BANKS,
    haloCapacity: MAX_SELECTIVE_GLOW_HALOS,

    enabled: options.enabled ?? true,
    mistEnabled: options.mistEnabled ?? true,
    selectiveGlowEnabled: options.selectiveGlowEnabled ?? true,
    presetId,
    mistDensity01: sanitize01(options.mistDensity01, preset.mistDensity01),
    selectiveGlowIntensity01: sanitize01(
      options.selectiveGlowIntensity01,
      preset.selectiveGlowIntensity01,
    ),

    horizonMistRgb: [0.18, 0.22, 0.24],
    baseFogNear: 20,
    baseFogFar: 48,
    calibratedFogNear: 20,
    calibratedFogFar: 48,

    mistCellX: new Int32Array(MAX_VALLEY_MIST_BANKS),
    mistCellZ: new Int32Array(MAX_VALLEY_MIST_BANKS),
    mistWorldX: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistBaseY: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistWorldZ: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistBaseScaleX: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistBaseScaleY: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistBaseOpacity: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistBasinWeight01: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistPhase: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistDriftSpeed: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistDriftRadius: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistComputedX: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistComputedY: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistComputedZ: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistComputedScaleX: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistComputedScaleY: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistComputedOpacity: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistComputedRotation: new Float32Array(MAX_VALLEY_MIST_BANKS),
    mistComputedRgb: new Float32Array(MAX_VALLEY_MIST_BANKS * 3),
    activeMistBankCount: 0,

    haloKind: new Uint8Array(MAX_SELECTIVE_GLOW_HALOS),
    haloAnchorX: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloAnchorY: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloAnchorZ: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloBaseScale: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloBaseAlpha: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloPhase: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloBaseRgb: new Float32Array(MAX_SELECTIVE_GLOW_HALOS * 3),
    haloComputedX: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloComputedY: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloComputedZ: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloComputedScale: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloComputedOpacity: new Float32Array(MAX_SELECTIVE_GLOW_HALOS),
    haloComputedRgb: new Float32Array(MAX_SELECTIVE_GLOW_HALOS * 3),
    activeGlowHaloCount: 0,

    effectiveMistOpacity01: 0,
    effectiveGlowStrength01: 0,
    springHaloCount: 0,
    waterfallHaloCount: 0,
    hearthHaloCount: 0,
    biomeHaloCount: 0,
    elapsedTime: 0,
    tick: 0,
  };

  const waterLevel =
    typeof options.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : 1.12;
  updateHorizonFogCalibrationInPlace(state, options);
  populateValleyMistBanks(grid, state, options.flow, options.moisture, waterLevel);
  gatherSelectiveGlowHalosInPlace(grid, state, options);
  evaluateComputedTransformsInPlace(grid, state, options);
  return state;
}

export function applyValleyMistPreset(
  state: LivingValleyMistAndGlowState,
  presetId: ValleyMistPresetId,
): ValleyMistPresetId {
  if (!state) return 'gentle_valley';
  const safeId = sanitizeValleyMistPresetId(presetId, state.presetId);
  const spec = VALLEY_MIST_PRESETS[safeId];
  state.presetId = safeId;
  state.mistDensity01 = spec.mistDensity01;
  state.selectiveGlowIntensity01 = spec.selectiveGlowIntensity01;
  if (safeId !== 'crisp_clear') {
    state.enabled = true;
    state.mistEnabled = true;
    state.selectiveGlowEnabled = true;
  }
  return safeId;
}

export function setValleyMistEnabled(
  state: LivingValleyMistAndGlowState,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.mistEnabled = Boolean(enabled);
  return state.mistEnabled;
}

export function setSelectiveGlowEnabled(
  state: LivingValleyMistAndGlowState,
  enabled: boolean,
): boolean {
  if (!state) return false;
  state.selectiveGlowEnabled = Boolean(enabled);
  return state.selectiveGlowEnabled;
}

export function setValleyMistDensity01(
  state: LivingValleyMistAndGlowState,
  density01: number,
): number {
  if (!state) return 0;
  if (!Number.isFinite(density01)) return state.mistDensity01;
  state.mistDensity01 = clamp(density01, 0, 1);
  return state.mistDensity01;
}

export function setSelectiveGlowIntensity01(
  state: LivingValleyMistAndGlowState,
  intensity01: number,
): number {
  if (!state) return 0;
  if (!Number.isFinite(intensity01)) return state.selectiveGlowIntensity01;
  state.selectiveGlowIntensity01 = clamp(intensity01, 0, 1);
  return state.selectiveGlowIntensity01;
}

export function stepLivingValleyMistAndGlow(
  grid: LivingTerrainGrid,
  state: LivingValleyMistAndGlowState,
  deltaSec: number,
  options: StepLivingValleyMistAndGlowOptions = {},
): boolean {
  if (!grid || !state || !grid.heights) return false;
  if (!Number.isFinite(deltaSec) || deltaSec < 0) return false;
  if (grid.width !== state.width || grid.height !== state.height) return false;

  const clampedDelta = Math.min(deltaSec, MAX_VALLEY_MIST_DELTA_SEC);
  if (!options.prefersReducedMotion && clampedDelta > 0) {
    state.elapsedTime += clampedDelta;
  }
  state.tick += 1;

  updateHorizonFogCalibrationInPlace(state, options);
  gatherSelectiveGlowHalosInPlace(grid, state, options);
  evaluateComputedTransformsInPlace(grid, state, options);
  return true;
}

/**
 * Zero-allocation export of computed mist sprite coordinates & scales:
 * Layout per bank (stride 7): [x, y, z, scaleX, scaleY, opacity, rotation]
 */
export function writeValleyMistSpriteData(
  state: LivingValleyMistAndGlowState,
  outTransforms: Float32Array,
  outColors?: Float32Array,
): number {
  if (!state || !outTransforms || !state.enabled || !state.mistEnabled) return 0;
  const count = Math.min(
    state.activeMistBankCount,
    Math.floor(outTransforms.length / 7),
    outColors ? Math.floor(outColors.length / 3) : state.activeMistBankCount,
  );
  if (count <= 0) return 0;

  for (let i = 0; i < count; i += 1) {
    const base = i * 7;
    outTransforms[base] = state.mistComputedX[i];
    outTransforms[base + 1] = state.mistComputedY[i];
    outTransforms[base + 2] = state.mistComputedZ[i];
    outTransforms[base + 3] = state.mistComputedScaleX[i];
    outTransforms[base + 4] = state.mistComputedScaleY[i];
    outTransforms[base + 5] = state.mistComputedOpacity[i];
    outTransforms[base + 6] = state.mistComputedRotation[i];

    if (outColors) {
      const cBase = i * 3;
      outColors[cBase] = state.mistComputedRgb[cBase];
      outColors[cBase + 1] = state.mistComputedRgb[cBase + 1];
      outColors[cBase + 2] = state.mistComputedRgb[cBase + 2];
    }
  }
  return count;
}

/**
 * Zero-allocation export of computed selective glow sprite coordinates & opacities:
 * Layout per halo (stride 5): [x, y, z, scale, opacity]
 */
export function writeSelectiveGlowSpriteData(
  state: LivingValleyMistAndGlowState,
  outTransforms: Float32Array,
  outColors?: Float32Array,
): number {
  if (!state || !outTransforms || !state.enabled || !state.selectiveGlowEnabled) return 0;
  const count = Math.min(
    state.activeGlowHaloCount,
    Math.floor(outTransforms.length / 5),
    outColors ? Math.floor(outColors.length / 3) : state.activeGlowHaloCount,
  );
  if (count <= 0) return 0;

  for (let i = 0; i < count; i += 1) {
    const base = i * 5;
    outTransforms[base] = state.haloComputedX[i];
    outTransforms[base + 1] = state.haloComputedY[i];
    outTransforms[base + 2] = state.haloComputedZ[i];
    outTransforms[base + 3] = state.haloComputedScale[i];
    outTransforms[base + 4] = state.haloComputedOpacity[i];

    if (outColors) {
      const cBase = i * 3;
      outColors[cBase] = state.haloComputedRgb[cBase];
      outColors[cBase + 1] = state.haloComputedRgb[cBase + 1];
      outColors[cBase + 2] = state.haloComputedRgb[cBase + 2];
    }
  }
  return count;
}

export function sampleLivingValleyMistAndGlowSummary(
  state: LivingValleyMistAndGlowState | null | undefined,
): LivingValleyMistAndGlowSummary {
  if (!state) {
    return {
      enabled: false,
      mistEnabled: false,
      selectiveGlowEnabled: false,
      presetId: 'gentle_valley',
      presetLabelFa: VALLEY_MIST_PRESETS.gentle_valley.labelFa,
      mistDensityPercent: 0,
      selectiveGlowPercent: 0,
      activeMistBankCount: 0,
      activeGlowHaloCount: 0,
      springHaloCount: 0,
      waterfallHaloCount: 0,
      hearthHaloCount: 0,
      horizonFogNear: 20,
      horizonFogFar: 48,
      statusFa: 'خاموش',
    };
  }

  const presetSpec = VALLEY_MIST_PRESETS[state.presetId] ?? VALLEY_MIST_PRESETS.gentle_valley;
  const statusFa = !state.enabled
    ? 'متوقف'
    : state.mistEnabled && state.selectiveGlowEnabled
      ? 'مه و هاله فعال'
      : state.mistEnabled
        ? 'مه دره فعال'
        : state.selectiveGlowEnabled
          ? 'درخشش انتخابی فعال'
          : 'آرام';

  return {
    enabled: state.enabled,
    mistEnabled: state.mistEnabled,
    selectiveGlowEnabled: state.selectiveGlowEnabled,
    presetId: state.presetId,
    presetLabelFa: presetSpec.labelFa,
    mistDensityPercent: Math.round(clamp(state.mistDensity01, 0, 1) * 100),
    selectiveGlowPercent: Math.round(clamp(state.selectiveGlowIntensity01, 0, 1) * 100),
    activeMistBankCount: state.mistEnabled ? state.activeMistBankCount : 0,
    activeGlowHaloCount: state.selectiveGlowEnabled ? state.activeGlowHaloCount : 0,
    springHaloCount: state.selectiveGlowEnabled ? state.springHaloCount : 0,
    waterfallHaloCount: state.selectiveGlowEnabled ? state.waterfallHaloCount : 0,
    hearthHaloCount: state.selectiveGlowEnabled ? state.hearthHaloCount : 0,
    horizonFogNear: Math.round(state.calibratedFogNear * 10) / 10,
    horizonFogFar: Math.round(state.calibratedFogFar * 10) / 10,
    statusFa,
  };
}

export function createValleyMistAndGlowSnapshot(
  state: LivingValleyMistAndGlowState,
): ValleyMistAndGlowSnapshotV2 {
  return {
    schemaVersion: LIVING_VALLEY_MIST_GLOW_SCHEMA_VERSION,
    enabled: Boolean(state?.enabled),
    mistEnabled: Boolean(state?.mistEnabled),
    selectiveGlowEnabled: Boolean(state?.selectiveGlowEnabled),
    presetId: sanitizeValleyMistPresetId(state?.presetId, 'gentle_valley'),
    mistDensity01: sanitize01(state?.mistDensity01, 0.58),
    selectiveGlowIntensity01: sanitize01(state?.selectiveGlowIntensity01, 0.78),
  };
}

export function restoreValleyMistAndGlowSnapshot(
  state: LivingValleyMistAndGlowState,
  snapshot: unknown,
): boolean {
  if (!state || !snapshot || typeof snapshot !== 'object') return false;
  const candidate = snapshot as Partial<ValleyMistAndGlowSnapshotV2>;
  if (candidate.schemaVersion !== LIVING_VALLEY_MIST_GLOW_SCHEMA_VERSION) {
    return false;
  }

  const presetId = sanitizeValleyMistPresetId(candidate.presetId, 'gentle_valley');
  const preset = VALLEY_MIST_PRESETS[presetId];
  state.presetId = presetId;
  state.enabled = typeof candidate.enabled === 'boolean' ? candidate.enabled : true;
  state.mistEnabled = typeof candidate.mistEnabled === 'boolean' ? candidate.mistEnabled : true;
  state.selectiveGlowEnabled =
    typeof candidate.selectiveGlowEnabled === 'boolean' ? candidate.selectiveGlowEnabled : true;
  state.mistDensity01 = sanitize01(candidate.mistDensity01, preset.mistDensity01);
  state.selectiveGlowIntensity01 = sanitize01(
    candidate.selectiveGlowIntensity01,
    preset.selectiveGlowIntensity01,
  );
  return true;
}

export function resetLivingValleyMistAndGlowState(
  grid: LivingTerrainGrid,
  state: LivingValleyMistAndGlowState,
  options: CreateLivingValleyMistAndGlowOptions = {},
): void {
  if (!grid || !state) return;
  const presetId = sanitizeValleyMistPresetId(options.presetId, 'gentle_valley');
  const preset = VALLEY_MIST_PRESETS[presetId];
  state.enabled = options.enabled ?? true;
  state.mistEnabled = options.mistEnabled ?? true;
  state.selectiveGlowEnabled = options.selectiveGlowEnabled ?? true;
  state.presetId = presetId;
  state.mistDensity01 = sanitize01(options.mistDensity01, preset.mistDensity01);
  state.selectiveGlowIntensity01 = sanitize01(
    options.selectiveGlowIntensity01,
    preset.selectiveGlowIntensity01,
  );
  state.elapsedTime = 0;
  state.tick = 0;

  const waterLevel =
    typeof options.waterLevel === 'number' && Number.isFinite(options.waterLevel)
      ? options.waterLevel
      : 1.12;
  updateHorizonFogCalibrationInPlace(state, options);
  populateValleyMistBanks(grid, state, options.flow, options.moisture, waterLevel);
  gatherSelectiveGlowHalosInPlace(grid, state, options);
  evaluateComputedTransformsInPlace(grid, state, options);
}

export function disposeLivingValleyMistAndGlowState(
  state: LivingValleyMistAndGlowState | null | undefined,
): void {
  if (!state) return;
  state.activeMistBankCount = 0;
  state.activeGlowHaloCount = 0;
  state.springHaloCount = 0;
  state.waterfallHaloCount = 0;
  state.hearthHaloCount = 0;
  state.biomeHaloCount = 0;
  state.effectiveMistOpacity01 = 0;
  state.effectiveGlowStrength01 = 0;
  state.mistCellX.fill(0);
  state.mistCellZ.fill(0);
  state.mistWorldX.fill(0);
  state.mistBaseY.fill(0);
  state.mistWorldZ.fill(0);
  state.mistBaseScaleX.fill(0);
  state.mistBaseScaleY.fill(0);
  state.mistBaseOpacity.fill(0);
  state.mistBasinWeight01.fill(0);
  state.mistPhase.fill(0);
  state.mistDriftSpeed.fill(0);
  state.mistDriftRadius.fill(0);
  state.mistComputedX.fill(0);
  state.mistComputedY.fill(0);
  state.mistComputedZ.fill(0);
  state.mistComputedScaleX.fill(0);
  state.mistComputedScaleY.fill(0);
  state.mistComputedOpacity.fill(0);
  state.mistComputedRotation.fill(0);
  state.mistComputedRgb.fill(0);

  state.haloKind.fill(0);
  state.haloAnchorX.fill(0);
  state.haloAnchorY.fill(0);
  state.haloAnchorZ.fill(0);
  state.haloBaseScale.fill(0);
  state.haloBaseAlpha.fill(0);
  state.haloPhase.fill(0);
  state.haloBaseRgb.fill(0);
  state.haloComputedX.fill(0);
  state.haloComputedY.fill(0);
  state.haloComputedZ.fill(0);
  state.haloComputedScale.fill(0);
  state.haloComputedOpacity.fill(0);
  state.haloComputedRgb.fill(0);
}

export function disposeLivingValleyMistAndGlowResources(
  ...resources: Array<DisposableGpuResource | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const resource = resources[i];
    if (resource && typeof resource.dispose === 'function') {
      resource.dispose();
    }
  }
}
