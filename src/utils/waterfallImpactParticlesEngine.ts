import * as THREE from 'three';
import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import {
  resolveWaterfallPlungeInfo,
  selectDistinctWaterfallSpoutIndices,
  type WaterfallPlungeInfo,
} from './waterfallRibbonEngine';

const MATRIX_ELEMENT_COUNT = 16;
const MIN_WATERFALL_DROP = 0.0001;

export const MAX_WATERFALL_IMPACTS = 24;
export const FOAM_PARTICLES_PER_WATERFALL = 12;
export const MIST_PARTICLES_PER_WATERFALL = 8;
export const FALLING_STREAKS_PER_WATERFALL = 18;
export const SPLASH_RINGS_PER_WATERFALL = 2;

const _selectedImpactIndices = new Int32Array(MAX_WATERFALL_IMPACTS);
const _plungeScratch: WaterfallPlungeInfo = {
  active: false,
  plungeX: 0,
  plungeY: 0,
  plungeZ: 0,
  crestX: 0,
  crestY: 0,
  crestZ: 0,
  yaw: 0,
  tierCount: 1,
};

export interface WriteWaterfallImpactOptions {
  maxSpouts?: number;
  minSpoutSpacingCells?: number;
}

function writeParticleMatrix(
  matrices: Float32Array,
  particleIndex: number,
  x: number,
  y: number,
  z: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  yaw: number,
): void {
  const offset = particleIndex * MATRIX_ELEMENT_COUNT;
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  matrices[offset] = cosine * scaleX;
  matrices[offset + 1] = 0;
  matrices[offset + 2] = -sine * scaleX;
  matrices[offset + 3] = 0;
  matrices[offset + 4] = 0;
  matrices[offset + 5] = scaleY;
  matrices[offset + 6] = 0;
  matrices[offset + 7] = 0;
  matrices[offset + 8] = sine * scaleZ;
  matrices[offset + 9] = 0;
  matrices[offset + 10] = cosine * scaleZ;
  matrices[offset + 11] = 0;
  matrices[offset + 12] = x;
  matrices[offset + 13] = y;
  matrices[offset + 14] = z;
  matrices[offset + 15] = 1;
}

function getSafeImpactCount(grid: LivingTerrainGrid, flow: LivingWaterFlowState): number {
  if (
    !grid || !flow || grid.width !== flow.width || grid.height !== flow.height ||
    !grid.heights || grid.heights.length < grid.width * grid.height
  ) return 0;
  return Math.min(
    Number.isFinite(flow.waterfallCrownCount) ? Math.max(0, Math.floor(flow.waterfallCrownCount)) : 0,
    flow.waterfallCrownX.length,
    flow.waterfallCrownZ.length,
    flow.waterfallLowerCellX.length,
    flow.waterfallLowerCellZ.length,
    MAX_WATERFALL_IMPACTS,
  );
}

function resolveImpactSelection(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  maxByCapacity: number,
  options?: WriteWaterfallImpactOptions,
): { count: number; useSelected: boolean } {
  const useSelected =
    typeof options?.maxSpouts === 'number' &&
    Number.isFinite(options.maxSpouts) &&
    options.maxSpouts > 0;
  if (useSelected) {
    const cap = Math.min(Math.floor(options!.maxSpouts!), maxByCapacity, MAX_WATERFALL_IMPACTS);
    const count = selectDistinctWaterfallSpoutIndices(
      grid,
      flow,
      _selectedImpactIndices,
      cap,
      options?.minSpoutSpacingCells ?? 2,
    );
    return { count, useSelected: true };
  }
  return { count: Math.min(getSafeImpactCount(grid, flow), maxByCapacity), useSelected: false };
}

function getImpactLowerHeight(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  impactIndex: number,
): number {
  const crownX = flow.waterfallCrownX[impactIndex];
  const crownZ = flow.waterfallCrownZ[impactIndex];
  const lowerX = flow.waterfallLowerCellX[impactIndex];
  const lowerZ = flow.waterfallLowerCellZ[impactIndex];
  if (
    crownX < 0 || crownZ < 0 || lowerX < 0 || lowerZ < 0 ||
    crownX >= grid.width || lowerX >= grid.width ||
    crownZ >= grid.height || lowerZ >= grid.height
  ) return Number.NaN;

  const crownHeight = grid.heights[crownZ * grid.width + crownX];
  const lowerHeight = grid.heights[lowerZ * grid.width + lowerX];
  if (
    !Number.isFinite(crownHeight) || !Number.isFinite(lowerHeight) ||
    crownHeight - lowerHeight <= MIN_WATERFALL_DROP
  ) return Number.NaN;
  return lowerHeight;
}

/**
 * Writes low-profile horizontal splash-ring transforms directly at each cascade's true lake plunge point
 * with zero heap allocations.
 */
export function writeCascadeSplashRingMatrices(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteWaterfallImpactOptions,
): number {
  if (!matrices || !Number.isFinite(elapsedTime)) return 0;
  const capacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const { count: requested, useSelected } = resolveImpactSelection(
    grid,
    flow,
    Math.floor(capacity / SPLASH_RINGS_PER_WATERFALL),
    options,
  );
  if (requested <= 0) return 0;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  let written = 0;

  for (let i = 0; i < requested; i += 1) {
    const impactIndex = useSelected ? _selectedImpactIndices[i] : i;
    if (!resolveWaterfallPlungeInfo(grid, flow, impactIndex, _plungeScratch)) continue;

    for (let ring = 0; ring < SPLASH_RINGS_PER_WATERFALL; ring += 1) {
      const cycle = elapsedTime === 0
        ? 0.25 + ring * 0.45
        : (elapsedTime * 0.52 + ring * 0.5 + impactIndex * 0.23) % 1;
      const radiusScale = cellSize * (0.86 + cycle * 0.56);
      writeParticleMatrix(
        matrices,
        written,
        _plungeScratch.plungeX,
        _plungeScratch.plungeY + 0.025 + ring * 0.006,
        _plungeScratch.plungeZ,
        radiusScale,
        1,
        radiusScale,
        _plungeScratch.yaw + ring * 0.9,
      );
      written += 1;
    }
  }
  return written;
}

/**
 * Writes delicate, low-height plunge foam beads seated at the true cascade lake entry
 * and upper crest lip with zero heap allocations.
 */
export function writeCascadePlungeFoamMatrices(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteWaterfallImpactOptions,
): number {
  if (!matrices || !Number.isFinite(elapsedTime)) return 0;
  const capacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const { count: requested, useSelected } = resolveImpactSelection(
    grid,
    flow,
    Math.floor(capacity / FOAM_PARTICLES_PER_WATERFALL),
    options,
  );
  if (requested <= 0) return 0;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  let written = 0;

  for (let i = 0; i < requested; i += 1) {
    const impactIndex = useSelected ? _selectedImpactIndices[i] : i;
    if (!resolveWaterfallPlungeInfo(grid, flow, impactIndex, _plungeScratch)) continue;

    const phase = elapsedTime * 1.4 + impactIndex * 1.7;
    const plungeRingCount = FOAM_PARTICLES_PER_WATERFALL - 4;
    const ringRadius = cellSize * 0.34;

    // Low surface foam collar at lake plunge entry
    for (let particle = 0; particle < plungeRingCount; particle += 1) {
      const angle = particle * (Math.PI * 2 / plungeRingCount) + phase * 0.08;
      const pulse = Math.sin(phase + particle * 0.85);
      const radius = ringRadius + pulse * cellSize * 0.04;
      const scale = cellSize * (0.072 + (pulse + 1) * 0.014);
      writeParticleMatrix(
        matrices,
        written,
        _plungeScratch.plungeX + Math.cos(angle) * radius,
        _plungeScratch.plungeY + 0.028 + pulse * 0.008,
        _plungeScratch.plungeZ + Math.sin(angle) * radius,
        scale,
        scale * 0.28,
        scale,
        angle,
      );
      written += 1;
    }

    // Subtle crest foam beads hugging the upper rock lip
    const sideX = Math.cos(_plungeScratch.yaw);
    const sideZ = -Math.sin(_plungeScratch.yaw);
    for (let c = 0; c < 4; c += 1) {
      const lane = (c / 3 - 0.5) * cellSize * 0.42;
      const pulse = Math.sin(phase * 1.2 + c * 1.3);
      const scale = cellSize * (0.056 + (pulse + 1) * 0.01);
      writeParticleMatrix(
        matrices,
        written,
        _plungeScratch.crestX + sideX * lane,
        _plungeScratch.crestY + 0.092 + pulse * 0.008,
        _plungeScratch.crestZ + sideZ * lane,
        scale * 1.1,
        scale * 0.32,
        scale * 0.95,
        _plungeScratch.yaw,
      );
      written += 1;
    }
  }
  return written;
}

/**
 * Writes subtle low-lying mist wisps at each cascade's true lake plunge point with zero allocations.
 */
export function writeCascadePlungeMistMatrices(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteWaterfallImpactOptions,
): number {
  if (!matrices || !Number.isFinite(elapsedTime)) return 0;
  const capacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const { count: requested, useSelected } = resolveImpactSelection(
    grid,
    flow,
    Math.floor(capacity / MIST_PARTICLES_PER_WATERFALL),
    options,
  );
  if (requested <= 0) return 0;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  let written = 0;

  for (let i = 0; i < requested; i += 1) {
    const impactIndex = useSelected ? _selectedImpactIndices[i] : i;
    if (!resolveWaterfallPlungeInfo(grid, flow, impactIndex, _plungeScratch)) continue;

    for (let particle = 0; particle < MIST_PARTICLES_PER_WATERFALL; particle += 1) {
      const phase = (elapsedTime * 0.42 + particle * 0.173 + impactIndex * 0.091) % 1;
      const angle = particle * 2.399963 + elapsedTime * 0.12;
      const radius = cellSize * (0.16 + phase * 0.24);
      const scale = cellSize * (0.042 + Math.sin(phase * Math.PI) * 0.046);
      writeParticleMatrix(
        matrices,
        written,
        _plungeScratch.plungeX + Math.cos(angle) * radius,
        _plungeScratch.plungeY + 0.08 + phase * cellSize * 0.58,
        _plungeScratch.plungeZ + Math.sin(angle) * radius,
        scale * 1.3,
        scale * 0.72,
        scale * 1.3,
        angle,
      );
      written += 1;
    }
  }
  return written;
}

/** Writes a low ring of white foam directly into a reusable instance-matrix buffer. */
export function writeWaterfallFoamMatrices(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteWaterfallImpactOptions,
): number {
  if (!matrices || !Number.isFinite(elapsedTime)) return 0;
  const capacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const { count: requested, useSelected } = resolveImpactSelection(
    grid,
    flow,
    Math.floor(capacity / FOAM_PARTICLES_PER_WATERFALL),
    options,
  );
  if (requested <= 0) return 0;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  let written = 0;

  for (let i = 0; i < requested; i += 1) {
    const impactIndex = useSelected ? _selectedImpactIndices[i] : i;
    const lowerHeight = getImpactLowerHeight(grid, flow, impactIndex);
    if (!Number.isFinite(lowerHeight)) continue;
    const lowerX = flow.waterfallLowerCellX[impactIndex];
    const lowerZ = flow.waterfallLowerCellZ[impactIndex];
    const centerX = lowerX * cellSize - (grid.width - 1) * cellSize * 0.5;
    const centerZ = lowerZ * cellSize - (grid.height - 1) * cellSize * 0.5;
    const phase = elapsedTime * 1.4 + impactIndex * 1.7;
    const ringRadius = cellSize * 0.34;
    for (let particle = 0; particle < FOAM_PARTICLES_PER_WATERFALL; particle += 1) {
      const angle = particle * (Math.PI * 2 / FOAM_PARTICLES_PER_WATERFALL) + phase * 0.06;
      const pulse = Math.sin(phase + particle * 0.73);
      const radius = ringRadius + pulse * cellSize * 0.035;
      const scale = cellSize * (0.105 + (pulse + 1) * 0.012);
      writeParticleMatrix(
        matrices,
        written,
        centerX + Math.cos(angle) * radius,
        lowerHeight + 0.1 + pulse * 0.018,
        centerZ + Math.sin(angle) * radius,
        scale,
        scale * 0.48,
        scale,
        angle,
      );
      written += 1;
    }
  }
  return written;
}

/** Writes drifting mist positions directly into a reusable instance-matrix buffer. */
export function writeWaterfallMistMatrices(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteWaterfallImpactOptions,
): number {
  if (!matrices || !Number.isFinite(elapsedTime)) return 0;
  const capacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const { count: requested, useSelected } = resolveImpactSelection(
    grid,
    flow,
    Math.floor(capacity / MIST_PARTICLES_PER_WATERFALL),
    options,
  );
  if (requested <= 0) return 0;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  let written = 0;

  for (let i = 0; i < requested; i += 1) {
    const impactIndex = useSelected ? _selectedImpactIndices[i] : i;
    const lowerHeight = getImpactLowerHeight(grid, flow, impactIndex);
    if (!Number.isFinite(lowerHeight)) continue;
    const lowerX = flow.waterfallLowerCellX[impactIndex];
    const lowerZ = flow.waterfallLowerCellZ[impactIndex];
    const centerX = lowerX * cellSize - (grid.width - 1) * cellSize * 0.5;
    const centerZ = lowerZ * cellSize - (grid.height - 1) * cellSize * 0.5;
    for (let particle = 0; particle < MIST_PARTICLES_PER_WATERFALL; particle += 1) {
      const phase = (elapsedTime * 0.48 + particle * 0.173 + impactIndex * 0.091) % 1;
      const angle = particle * 2.399963 + elapsedTime * 0.12;
      const radius = cellSize * (0.18 + phase * 0.28);
      const scale = cellSize * (0.045 + Math.sin(phase * Math.PI) * 0.055);
      writeParticleMatrix(
        matrices,
        written,
        centerX + Math.cos(angle) * radius,
        lowerHeight + 0.18 + phase * cellSize * 1.25,
        centerZ + Math.sin(angle) * radius,
        scale,
        scale * 1.45,
        scale,
        angle,
      );
      written += 1;
    }
  }
  return written;
}

/** Animates visible water streaks from each waterfall crown down to its lower cell. */
export function writeWaterfallFallingStreakMatrices(
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  matrices: Float32Array,
  elapsedTime: number,
  options?: WriteWaterfallImpactOptions,
): number {
  if (!matrices || !Number.isFinite(elapsedTime)) return 0;
  const capacity = Math.floor(matrices.length / MATRIX_ELEMENT_COUNT);
  const { count: requested, useSelected } = resolveImpactSelection(
    grid,
    flow,
    Math.floor(capacity / FALLING_STREAKS_PER_WATERFALL),
    options,
  );
  if (requested <= 0) return 0;
  const cellSize = Number.isFinite(grid.cellSize) && grid.cellSize > 0 ? grid.cellSize : 1;
  let written = 0;

  for (let i = 0; i < requested; i += 1) {
    const impactIndex = useSelected ? _selectedImpactIndices[i] : i;
    const lowerHeight = getImpactLowerHeight(grid, flow, impactIndex);
    if (!Number.isFinite(lowerHeight)) continue;
    const crownX = flow.waterfallCrownX[impactIndex];
    const crownZ = flow.waterfallCrownZ[impactIndex];
    const lowerX = flow.waterfallLowerCellX[impactIndex];
    const lowerZ = flow.waterfallLowerCellZ[impactIndex];
    const crownHeight = grid.heights[crownZ * grid.width + crownX];
    const dropHeight = crownHeight - lowerHeight;
    const deltaX = lowerX - crownX;
    const deltaZ = lowerZ - crownZ;
    const directionLength = Math.sqrt(deltaX * deltaX + deltaZ * deltaZ);
    const sideX = -deltaZ / directionLength;
    const sideZ = deltaX / directionLength;
    const centerX = lowerX * cellSize - (grid.width - 1) * cellSize * 0.5;
    const centerZ = lowerZ * cellSize - (grid.height - 1) * cellSize * 0.5;

    for (let particle = 0; particle < FALLING_STREAKS_PER_WATERFALL; particle += 1) {
      const phase = (elapsedTime * 1.25 + particle / FALLING_STREAKS_PER_WATERFALL + impactIndex * 0.037) % 1;
      const lane = ((particle * 7) % FALLING_STREAKS_PER_WATERFALL) /
        (FALLING_STREAKS_PER_WATERFALL - 1) - 0.5;
      const sway = Math.sin(elapsedTime * 2.8 + particle * 1.9) * cellSize * 0.035;
      const lateral = lane * cellSize * 0.82 + sway;
      const scale = 0.72 + (particle % 4) * 0.12;
      const yaw = Math.atan2(deltaX, deltaZ);
      writeParticleMatrix(
        matrices,
        written,
        centerX + sideX * lateral,
        crownHeight - phase * dropHeight,
        centerZ + sideZ * lateral,
        cellSize * 0.052 * scale,
        cellSize * (0.18 + (particle % 3) * 0.045),
        cellSize * 0.052 * scale,
        yaw,
      );
      written += 1;
    }
  }
  return written;
}

export function disposeWaterfallImpactResources(
  ...resources: Array<{ dispose?: () => void } | null | undefined>
): void {
  for (let i = 0; i < resources.length; i += 1) {
    const res = resources[i];
    if (res && typeof res.dispose === 'function') {
      res.dispose();
    }
  }
}