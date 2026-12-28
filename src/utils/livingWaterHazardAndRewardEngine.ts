/**
 * Living Water Visual Mode (Water vs Deep Magma), Village Flood Hazard,
 * and Healthy Water Body Rewards (Instanced Boats & Flying Simurgh/Dragon) Engine.
 *
 * Pure, deterministic, SSR/test-safe module with strict `Number.isFinite` guards
 * and ZERO heap allocations inside per-frame matrix writers.
 */

import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import type { LivingSpringPlacementState } from './livingSpringPlacementEngine';
import type { ThermalPresetId } from './thermalPerformanceEngine';
import type { GraphicsQuality } from './graphicsProfile';

export type SurfaceLiquidVisualMode = 'water' | 'deep_magma_warning' | 'hell_lava';

export type FloodSeverity = 'none' | 'warning' | 'active';

export interface WaterVisualModeParams {
  readonly isHellMode: boolean;
  readonly isVolcanicBiome: boolean;
  readonly minCarvedDelta: number;
  readonly waterDepthAtCenter?: number;
}

export interface WaterVisualModeResult {
  readonly mode: SurfaceLiquidVisualMode;
  readonly isDeepLavaWarning: boolean;
  readonly surfaceColorHex: string;
  readonly warningLabelFa: string | null;
}

export interface FloodHazardConfig {
  readonly villageInnerRadiusCells: number;
  readonly warningWaterDepth: number;
  readonly activeFloodWaterDepth: number;
  readonly warningFloodCellCount: number;
  readonly activeFloodCellCount: number;
  readonly minPopulationFloor: number;
  readonly minMoraleFloor: number;
  readonly minStabilityFloor: number;
}

export const VILLAGE_FLOOD_CONFIG: Readonly<FloodHazardConfig> = Object.freeze({
  villageInnerRadiusCells: 3.4,
  warningWaterDepth: 0.14,
  activeFloodWaterDepth: 0.28,
  warningFloodCellCount: 2,
  activeFloodCellCount: 4,
  minPopulationFloor: 10,
  minMoraleFloor: 20,
  minStabilityFloor: 18,
});

export const VOLCANIC_MAGMA_CARVE_THRESHOLD = -2.25;

export interface VillageFloodEvaluation {
  readonly severity: FloodSeverity;
  readonly isVillageFlooded: boolean;
  readonly floodedVillageCells: number;
  readonly maxVillageWaterDepth: number;
  readonly populationPenalty: number;
  readonly moralePenalty: number;
  readonly stabilityPenalty: number;
  readonly warningLabelFa: string | null;
  readonly hintFa: string | null;
}

export interface FloodPenaltyApplyResult {
  readonly nextPopulation: number;
  readonly nextMorale: number;
  readonly nextStability: number;
  readonly appliedPopulationLoss: number;
  readonly appliedMoraleLoss: number;
  readonly appliedStabilityLoss: number;
  readonly antiSoftLockClamped: boolean;
}

export interface HealthyWaterRewardBudgets {
  readonly maxBoats: number;
  readonly maxSimurghs: number;
  readonly enabled: boolean;
}

export interface HealthyWaterRewardEvaluation {
  readonly active: boolean;
  readonly healthyWaterCellCount: number;
  readonly waterCoveragePercent: number;
  readonly springCount: number;
  readonly boatCount: number;
  readonly simurghCount: number;
  readonly anchorSimX: number;
  readonly anchorSimY: number;
  readonly anchorSimZ: number;
  readonly badgeLabelFa: string | null;
}

export interface RewardTransformScratch {
  readonly boatPositionsX: Float32Array;
  readonly boatPositionsZ: Float32Array;
  readonly boatBaseY: Float32Array;
  readonly boatPhase: Float32Array;
  boatCount: number;
  springAnchorX: number;
  springAnchorY: number;
  springAnchorZ: number;
  simurghCount: number;
}

export const MAX_REWARD_BOATS = 6;
export const MAX_REWARD_SIMURGHS = 2;

const MATRIX_STRIDE = 16;
const WATER_COLOR_HEALTHY_HEX = '#1fa7c9';
const WATER_COLOR_VOLCANIC_DEEP_HEX = '#d9480f';
const WATER_COLOR_HELL_HEX = '#ea580c';

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Guarantees normal dug basins NEVER look like red lava.
 * Magma appearance & warning only trigger in Hell mode or deep excavation inside a volcanic biome.
 */
export function resolveWaterVsLavaVisualMode(
  params: WaterVisualModeParams,
): WaterVisualModeResult {
  if (params.isHellMode) {
    return {
      mode: 'hell_lava',
      isDeepLavaWarning: true,
      surfaceColorHex: WATER_COLOR_HELL_HEX,
      warningLabelFa: 'دریاچه گدازه فعال است؛ احتیاط کنید.',
    };
  }

  const safeCarvedDelta = finiteOr(params.minCarvedDelta, 0);
  if (params.isVolcanicBiome && safeCarvedDelta <= VOLCANIC_MAGMA_CARVE_THRESHOLD) {
    return {
      mode: 'deep_magma_warning',
      isDeepLavaWarning: true,
      surfaceColorHex: WATER_COLOR_VOLCANIC_DEEP_HEX,
      warningLabelFa: 'هشدار ماگما: حفر بیش از حد به لایه گدازه آتشفشانی رسید!',
    };
  }

  return {
    mode: 'water',
    isDeepLavaWarning: false,
    surfaceColorHex: WATER_COLOR_HEALTHY_HEX,
    warningLabelFa: null,
  };
}

/**
 * Detects whether excess water has inundated the central village plateau.
 * Pure, zero-allocation scan across the inner village radius.
 */
export function evaluateVillageFloodHazard(
  grid: LivingTerrainGrid | null | undefined,
  flow: LivingWaterFlowState | null | undefined,
  options?: {
    readonly villageCenterX?: number;
    readonly villageCenterZ?: number;
    readonly villageRadiusCells?: number;
  },
): VillageFloodEvaluation {
  if (!grid || !flow || !grid.heights || !flow.waterDepth) {
    return {
      severity: 'none',
      isVillageFlooded: false,
      floodedVillageCells: 0,
      maxVillageWaterDepth: 0,
      populationPenalty: 0,
      moralePenalty: 0,
      stabilityPenalty: 0,
      warningLabelFa: null,
      hintFa: null,
    };
  }

  const width = Math.max(0, grid.width | 0);
  const height = Math.max(0, grid.height | 0);
  const cellCount = width * height;
  if (cellCount <= 0 || flow.waterDepth.length < cellCount) {
    return {
      severity: 'none',
      isVillageFlooded: false,
      floodedVillageCells: 0,
      maxVillageWaterDepth: 0,
      populationPenalty: 0,
      moralePenalty: 0,
      stabilityPenalty: 0,
      warningLabelFa: null,
      hintFa: null,
    };
  }

  const cx = finiteOr(options?.villageCenterX, (width - 1) * 0.5);
  const cz = finiteOr(options?.villageCenterZ, (height - 1) * 0.5);
  const radius = clamp(
    finiteOr(options?.villageRadiusCells, VILLAGE_FLOOD_CONFIG.villageInnerRadiusCells),
    1.5,
    Math.max(width, height) * 0.45,
  );
  const radiusSq = radius * radius;

  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minZ = Math.max(0, Math.floor(cz - radius));
  const maxZ = Math.min(height - 1, Math.ceil(cz + radius));

  let floodedVillageCells = 0;
  let deepFloodCells = 0;
  let maxVillageWaterDepth = 0;

  for (let z = minZ; z <= maxZ; z += 1) {
    const dz = z - cz;
    const rowOffset = z * width;
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      if (dx * dx + dz * dz > radiusSq) continue;
      const idx = rowOffset + x;
      const d = flow.waterDepth[idx];
      if (!Number.isFinite(d) || d <= 0) continue;
      if (d > maxVillageWaterDepth) {
        maxVillageWaterDepth = d;
      }
      if (d >= VILLAGE_FLOOD_CONFIG.warningWaterDepth) {
        floodedVillageCells += 1;
      }
      if (d >= VILLAGE_FLOOD_CONFIG.activeFloodWaterDepth) {
        deepFloodCells += 1;
      }
    }
  }

  const roundedDepth = Number(maxVillageWaterDepth.toFixed(2));
  const isActive =
    deepFloodCells >= VILLAGE_FLOOD_CONFIG.activeFloodCellCount ||
    (floodedVillageCells >= VILLAGE_FLOOD_CONFIG.activeFloodCellCount + 2 &&
      maxVillageWaterDepth >= VILLAGE_FLOOD_CONFIG.warningWaterDepth * 1.45);

  if (isActive) {
    const intensity = clamp(
      (deepFloodCells + floodedVillageCells * 0.5) / 10 + maxVillageWaterDepth * 0.35,
      0.5,
      1.8,
    );
    return {
      severity: 'active',
      isVillageFlooded: true,
      floodedVillageCells,
      maxVillageWaterDepth: roundedDepth,
      populationPenalty: Math.max(1, Math.min(6, Math.round(2 * intensity))),
      moralePenalty: Math.max(2, Math.min(10, Math.round(4 * intensity))),
      stabilityPenalty: Math.max(1, Math.min(7, Math.round(3 * intensity))),
      warningLabelFa: 'سیلاب در روستا! خانه‌ها زیر آب رفته‌اند.',
      hintFa: 'با ابزار «بلندی» زمین پیرامون روستا را بالا بیاورید تا سیل مهار شود.',
    };
  }

  if (floodedVillageCells >= VILLAGE_FLOOD_CONFIG.warningFloodCellCount) {
    return {
      severity: 'warning',
      isVillageFlooded: false,
      floodedVillageCells,
      maxVillageWaterDepth: roundedDepth,
      populationPenalty: 0,
      moralePenalty: 2,
      stabilityPenalty: 1,
      warningLabelFa: 'هشدار آب‌گرفتگی در حاشیه روستا',
      hintFa: 'برای جلوگیری از سیلاب، بستر روستا را کمی بالا بیاورید.',
    };
  }

  return {
    severity: 'none',
    isVillageFlooded: false,
    floodedVillageCells,
    maxVillageWaterDepth: roundedDepth,
    populationPenalty: 0,
    moralePenalty: 0,
    stabilityPenalty: 0,
    warningLabelFa: null,
    hintFa: null,
  };
}

/**
 * Applies a flood tick penalty to village population, morale, and stability
 * while strictly honoring anti-Soft-Lock recovery floors.
 */
export function applyVillageFloodPenalty(params: {
  readonly evaluation: VillageFloodEvaluation;
  readonly population: number;
  readonly morale: number;
  readonly stability: number;
}): FloodPenaltyApplyResult {
  const safePop = Math.max(0, Math.round(finiteOr(params.population, 0)));
  const safeMorale = clamp(finiteOr(params.morale, 75), 0, 100);
  const safeStability = clamp(finiteOr(params.stability, 75), 0, 100);

  if (params.evaluation.severity !== 'active') {
    return {
      nextPopulation: safePop,
      nextMorale: safeMorale,
      nextStability: safeStability,
      appliedPopulationLoss: 0,
      appliedMoraleLoss: 0,
      appliedStabilityLoss: 0,
      antiSoftLockClamped: false,
    };
  }

  const popFloor = Math.min(safePop, VILLAGE_FLOOD_CONFIG.minPopulationFloor);
  const moraleFloor = Math.min(safeMorale, VILLAGE_FLOOD_CONFIG.minMoraleFloor);
  const stabFloor = Math.min(safeStability, VILLAGE_FLOOD_CONFIG.minStabilityFloor);

  const rawPop = safePop - Math.max(0, Math.round(finiteOr(params.evaluation.populationPenalty, 0)));
  const rawMorale = safeMorale - Math.max(0, Math.round(finiteOr(params.evaluation.moralePenalty, 0)));
  const rawStab = safeStability - Math.max(0, Math.round(finiteOr(params.evaluation.stabilityPenalty, 0)));

  const antiSoftLockClamped =
    rawPop < popFloor || rawMorale < moraleFloor || rawStab < stabFloor;

  const nextPopulation = Math.max(popFloor, rawPop);
  const nextMorale = Math.max(moraleFloor, rawMorale);
  const nextStability = Math.max(stabFloor, rawStab);

  return {
    nextPopulation,
    nextMorale,
    nextStability,
    appliedPopulationLoss: safePop - nextPopulation,
    appliedMoraleLoss: safeMorale - nextMorale,
    appliedStabilityLoss: safeStability - nextStability,
    antiSoftLockClamped,
  };
}

/**
 * Resolves InstancedMesh budgets honoring Auto Lite / thermal presets and reduced motion.
 */
export function resolveWaterRewardBudgets(
  thermalPresetId: ThermalPresetId = 'balanced',
  graphicsQuality: GraphicsQuality = 'high',
  prefersReducedMotion = false,
): HealthyWaterRewardBudgets {
  if (thermalPresetId === 'ultra_cool' || graphicsQuality === 'medium') {
    return {
      maxBoats: 2,
      maxSimurghs: 1,
      enabled: true,
    };
  }
  if (prefersReducedMotion || thermalPresetId === 'balanced') {
    return {
      maxBoats: 4,
      maxSimurghs: 1,
      enabled: true,
    };
  }
  return {
    maxBoats: MAX_REWARD_BOATS,
    maxSimurghs: MAX_REWARD_SIMURGHS,
    enabled: true,
  };
}

/**
 * Evaluates whether the player has earned the living visual water reward
 * (small boats sailing across healthy basins and/or Simurgh soaring above a large spring).
 */
export function evaluateHealthyWaterReward(params: {
  readonly grid: LivingTerrainGrid | null | undefined;
  readonly flow: LivingWaterFlowState | null | undefined;
  readonly placementState?: LivingSpringPlacementState | null;
  readonly isHellMode: boolean;
  readonly isDeepLavaWarning?: boolean;
  readonly floodSeverity: FloodSeverity;
  readonly thermalPresetId?: ThermalPresetId;
  readonly graphicsQuality?: GraphicsQuality;
  readonly prefersReducedMotion?: boolean;
}): HealthyWaterRewardEvaluation {
  const empty: HealthyWaterRewardEvaluation = {
    active: false,
    healthyWaterCellCount: 0,
    waterCoveragePercent: 0,
    springCount: 0,
    boatCount: 0,
    simurghCount: 0,
    anchorSimX: 0,
    anchorSimY: 1,
    anchorSimZ: 0,
    badgeLabelFa: null,
  };

  if (
    params.isHellMode ||
    params.isDeepLavaWarning ||
    params.floodSeverity === 'active' ||
    !params.grid ||
    !params.flow ||
    !params.grid.heights ||
    !params.flow.waterDepth
  ) {
    return empty;
  }

  const width = Math.max(0, params.grid.width | 0);
  const height = Math.max(0, params.grid.height | 0);
  const cellCount = width * height;
  if (cellCount <= 0 || params.flow.waterDepth.length < cellCount) {
    return empty;
  }

  const cellSize = finiteOr(params.grid.cellSize, 1.15) > 0 ? params.grid.cellSize : 1.15;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  let healthyWaterCellCount = 0;
  let deepestWater = 0;
  let anchorSimX = 0;
  let anchorSimY = 1;
  let anchorSimZ = 0;

  for (let z = 0; z < height; z += 1) {
    const rowOffset = z * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const d = params.flow.waterDepth[idx];
      if (!Number.isFinite(d) || d <= 0.08) continue;
      healthyWaterCellCount += 1;
      if (d > deepestWater) {
        deepestWater = d;
        anchorSimX = x * cellSize - halfSpanX;
        anchorSimZ = z * cellSize - halfSpanZ;
        const h = Number.isFinite(params.grid.heights[idx]) ? params.grid.heights[idx] : 0;
        anchorSimY = h + d;
      }
    }
  }

  const springCount = params.placementState?.springs?.length ?? 0;
  const waterCoveragePercent = Math.round(clamp((healthyWaterCellCount / cellCount) * 100, 0, 100));

  // Unlock reward when player crafts a healthy basin (>= 10 wet cells) or plants >= 2 healthy springs
  const hasHealthyBasin = healthyWaterCellCount >= 10 || waterCoveragePercent >= 4;
  const hasHealthySpringCluster = springCount >= 2 && healthyWaterCellCount >= 4;

  if (!hasHealthyBasin && !hasHealthySpringCluster) {
    return {
      ...empty,
      healthyWaterCellCount,
      waterCoveragePercent,
      springCount,
    };
  }

  if (springCount > 0 && params.placementState?.springs[0]) {
    const sp = params.placementState.springs[0];
    const spIdx = Math.min(cellCount - 1, Math.max(0, (sp.z | 0) * width + (sp.x | 0)));
    anchorSimX = (sp.x | 0) * cellSize - halfSpanX;
    anchorSimZ = (sp.z | 0) * cellSize - halfSpanZ;
    const spH = Number.isFinite(params.grid.heights[spIdx]) ? params.grid.heights[spIdx] : 0;
    const spD = Number.isFinite(params.flow.waterDepth[spIdx]) ? params.flow.waterDepth[spIdx] : 0;
    anchorSimY = spH + Math.max(0.25, spD);
  }

  const budgets = resolveWaterRewardBudgets(
    params.thermalPresetId ?? 'balanced',
    params.graphicsQuality ?? 'high',
    Boolean(params.prefersReducedMotion),
  );

  const boatCount = hasHealthyBasin
    ? Math.min(budgets.maxBoats, Math.max(1, Math.floor(healthyWaterCellCount / 14)))
    : 0;
  const simurghCount = springCount >= 1 || healthyWaterCellCount >= 16
    ? Math.min(budgets.maxSimurghs, springCount >= 3 ? 2 : 1)
    : 0;

  let badgeLabelFa = 'پهنه آبی سالم و زنده';
  if (boatCount > 0 && simurghCount > 0) {
    badgeLabelFa = 'چشمه پرآوازه: قایق‌ها و سیمرغ بیدار شدند!';
  } else if (boatCount > 0) {
    badgeLabelFa = 'دریاچه سالم: قایق‌ها به حرکت درآمدند!';
  } else if (simurghCount > 0) {
    badgeLabelFa = 'چشمه زنده: سیمرغ بر فراز آب می‌چرخد!';
  }

  return {
    active: boatCount > 0 || simurghCount > 0,
    healthyWaterCellCount,
    waterCoveragePercent,
    springCount,
    boatCount,
    simurghCount,
    anchorSimX: Number.isFinite(anchorSimX) ? anchorSimX : 0,
    anchorSimY: Number.isFinite(anchorSimY) ? anchorSimY : 1,
    anchorSimZ: Number.isFinite(anchorSimZ) ? anchorSimZ : 0,
    badgeLabelFa,
  };
}

export function createRewardTransformScratch(): RewardTransformScratch {
  return {
    boatPositionsX: new Float32Array(MAX_REWARD_BOATS),
    boatPositionsZ: new Float32Array(MAX_REWARD_BOATS),
    boatBaseY: new Float32Array(MAX_REWARD_BOATS),
    boatPhase: new Float32Array(MAX_REWARD_BOATS),
    boatCount: 0,
    springAnchorX: 0,
    springAnchorY: 1.5,
    springAnchorZ: 0,
    simurghCount: 0,
  };
}

/**
 * Deterministically samples sailing boat anchor points from healthy deep-water cells (Zero-GC).
 */
export function syncWaterRewardAnchorsInPlace(
  scratch: RewardTransformScratch,
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  evaluation: HealthyWaterRewardEvaluation,
): void {
  scratch.springAnchorX = evaluation.anchorSimX;
  scratch.springAnchorY = evaluation.anchorSimY;
  scratch.springAnchorZ = evaluation.anchorSimZ;
  scratch.simurghCount = Math.min(MAX_REWARD_SIMURGHS, Math.max(0, evaluation.simurghCount | 0));

  const targetBoats = Math.min(MAX_REWARD_BOATS, Math.max(0, evaluation.boatCount | 0));
  if (targetBoats === 0 || !grid.heights || !flow.waterDepth) {
    scratch.boatCount = 0;
    return;
  }

  const width = Math.max(1, grid.width | 0);
  const height = Math.max(1, grid.height | 0);
  const cellSize = finiteOr(grid.cellSize, 1.15) > 0 ? grid.cellSize : 1.15;
  const halfSpanX = (width - 1) * cellSize * 0.5;
  const halfSpanZ = (height - 1) * cellSize * 0.5;

  let placed = 0;
  const step = Math.max(1, Math.floor((width * height) / 48));

  // Pass 1: prefer deeper cells spread apart
  for (let pass = 0; pass < 2 && placed < targetBoats; pass += 1) {
    const minDepth = pass === 0 ? 0.22 : 0.08;
    const minSpacing = pass === 0 ? cellSize * 2.4 : cellSize * 1.1;
    const minSpacingSq = minSpacing * minSpacing;

    for (let i = 0; i < width * height && placed < targetBoats; i += step) {
      const d = flow.waterDepth[i];
      if (!Number.isFinite(d) || d < minDepth) continue;
      const gx = i % width;
      const gz = (i / width) | 0;
      const wx = gx * cellSize - halfSpanX;
      const wz = gz * cellSize - halfSpanZ;

      let tooClose = false;
      for (let b = 0; b < placed; b += 1) {
        const dx = wx - scratch.boatPositionsX[b];
        const dz = wz - scratch.boatPositionsZ[b];
        if (dx * dx + dz * dz < minSpacingSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const h = Number.isFinite(grid.heights[i]) ? grid.heights[i] : 0;
      scratch.boatPositionsX[placed] = wx;
      scratch.boatPositionsZ[placed] = wz;
      scratch.boatBaseY[placed] = h + d + 0.04;
      scratch.boatPhase[placed] = placed * 1.73 + (gx * 0.37 + gz * 0.53);
      placed += 1;
    }
  }

  scratch.boatCount = placed;
}

/**
 * Zero-Allocation writer for boat InstancedMesh matrices directly into Float32Array.
 * Each boat gently bobs and circles its calm water anchor.
 */
export function writeBoatRewardMatricesInPlace(
  scratch: RewardTransformScratch,
  outMatrices: Float32Array,
  elapsedSec: number,
  prefersReducedMotion = false,
): number {
  const count = Math.min(scratch.boatCount, MAX_REWARD_BOATS);
  const maxByBuffer = Math.floor(outMatrices.length / MATRIX_STRIDE);
  const activeCount = Math.min(count, maxByBuffer);
  const t = prefersReducedMotion ? 0 : finiteOr(elapsedSec, 0);

  for (let i = 0; i < activeCount; i += 1) {
    const phase = scratch.boatPhase[i];
    const orbitAngle = t * 0.42 + phase;
    const orbitR = prefersReducedMotion ? 0 : 0.24;
    const x = scratch.boatPositionsX[i] + Math.cos(orbitAngle) * orbitR;
    const z = scratch.boatPositionsZ[i] + Math.sin(orbitAngle) * orbitR;
    const bob = prefersReducedMotion ? 0 : Math.sin(t * 2.1 + phase) * 0.025;
    const y = scratch.boatBaseY[i] + bob;

    const heading = orbitAngle + Math.PI * 0.5;
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    const scale = 0.62 + (i % 2) * 0.14;
    const o = i * MATRIX_STRIDE;

    outMatrices[o] = c * scale;
    outMatrices[o + 1] = 0;
    outMatrices[o + 2] = -s * scale;
    outMatrices[o + 3] = 0;

    outMatrices[o + 4] = 0;
    outMatrices[o + 5] = scale;
    outMatrices[o + 6] = 0;
    outMatrices[o + 7] = 0;

    outMatrices[o + 8] = s * scale;
    outMatrices[o + 9] = 0;
    outMatrices[o + 10] = c * scale;
    outMatrices[o + 11] = 0;

    outMatrices[o + 12] = x;
    outMatrices[o + 13] = y;
    outMatrices[o + 14] = z;
    outMatrices[o + 15] = 1;
  }

  return activeCount;
}

/**
 * Zero-Allocation writer for soaring Simurgh/Sky-Dragon InstancedMesh matrices directly into Float32Array.
 */
export function writeSimurghRewardMatricesInPlace(
  scratch: RewardTransformScratch,
  outMatrices: Float32Array,
  elapsedSec: number,
  prefersReducedMotion = false,
): number {
  const count = Math.min(scratch.simurghCount, MAX_REWARD_SIMURGHS);
  const maxByBuffer = Math.floor(outMatrices.length / MATRIX_STRIDE);
  const activeCount = Math.min(count, maxByBuffer);
  const t = prefersReducedMotion ? 0 : finiteOr(elapsedSec, 0);

  for (let i = 0; i < activeCount; i += 1) {
    const angle = t * (0.48 + i * 0.14) + i * Math.PI;
    const radius = 1.9 + i * 1.1;
    const x = scratch.springAnchorX + Math.cos(angle) * radius;
    const z = scratch.springAnchorZ + Math.sin(angle) * radius;
    const altitude = 2.0 + i * 0.65 + (prefersReducedMotion ? 0 : Math.sin(t * 1.4 + i * 2.1) * 0.24);
    const y = scratch.springAnchorY + altitude;

    // Gentle wing-beat vertical scale modulation (GPU-friendly Zero-GC)
    const flapScaleY = prefersReducedMotion ? 1 : 0.84 + Math.sin(t * 6.5 + i * 1.7) * 0.28;
    const scaleXZ = 0.82 - i * 0.1;

    const heading = angle + Math.PI * 0.5;
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    const o = i * MATRIX_STRIDE;

    outMatrices[o] = c * scaleXZ;
    outMatrices[o + 1] = 0;
    outMatrices[o + 2] = -s * scaleXZ;
    outMatrices[o + 3] = 0;

    outMatrices[o + 4] = 0;
    outMatrices[o + 5] = flapScaleY * scaleXZ;
    outMatrices[o + 6] = 0;
    outMatrices[o + 7] = 0;

    outMatrices[o + 8] = s * scaleXZ;
    outMatrices[o + 9] = 0;
    outMatrices[o + 10] = c * scaleXZ;
    outMatrices[o + 11] = 0;

    outMatrices[o + 12] = x;
    outMatrices[o + 13] = y;
    outMatrices[o + 14] = z;
    outMatrices[o + 15] = 1;
  }

  return activeCount;
}
