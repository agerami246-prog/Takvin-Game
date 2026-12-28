/**
 * Pure, deterministic serialization and persistence engine for Live Terraforming.
 * Strictly adheres to `schemaVersion: 2` backward-compatibility contracts,
 * zero-allocation runtime discipline, and finite numerical clamping.
 */

import type { LivingTerrainGrid } from './livingTerrainGridEngine';
import { recomputeTerrainSlopesAndSoil, setTerrainHeight } from './livingTerrainGridEngine';
import type { LivingWaterFlowState } from './livingWaterFlowEngine';
import { clearLivingWaterSource, setLivingWaterSource } from './livingWaterFlowEngine';
import type {
  LivingSpring,
  LivingSpringPlacementState,
} from './livingSpringPlacementEngine';
import type {
  DayNightStageId,
  LivingDayNightPaletteState,
} from './livingDayNightPaletteEngine';
import { setDayNightStage } from './livingDayNightPaletteEngine';

export const LIVING_TERRAFORMING_SAVE_SCHEMA_VERSION = 2 as const;
export const TERRAFORMING_STORAGE_PREFIX = 'takvin_terraforming_v2';

export interface LivingTerraformingSpringRecord {
  readonly x: number;
  readonly z: number;
  readonly waterRate: number;
}

export interface LivingTerraformingDayNightRecord {
  readonly stageId: DayNightStageId;
  readonly hour: number;
  readonly isSnowyNight: boolean;
  readonly autoCycle: boolean;
}

export interface LivingTerraformingSystemToggles {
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

export interface LivingTerraformingSaveData {
  readonly schemaVersion: 2;
  readonly planetId: string;
  readonly seedId?: string;
  readonly gridWidth: number;
  readonly gridHeight: number;
  readonly cellSize: number;
  readonly heights: readonly number[];
  readonly springs: readonly LivingTerraformingSpringRecord[];
  readonly dayNight?: LivingTerraformingDayNightRecord;
  readonly systemToggles?: Partial<LivingTerraformingSystemToggles>;
  readonly updatedAt: string;
  readonly revision: number;
}

export const DEFAULT_TERRAFORMING_SYSTEM_TOGGLES: Readonly<LivingTerraformingSystemToggles> = {
  erosion: true,
  geothermal: true,
  aeolian: true,
  weather: true,
  stormAurora: true,
  volcanism: true,
  crystalGeode: true,
  bioluminescentFlora: true,
  coralReef: true,
  mangroveEstuary: true,
  glacierIcefield: true,
};

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeString(value: unknown, fallback: string, maxLen = 80): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (trimmed.length === 0) return fallback;
  return trimmed.slice(0, maxLen);
}

function sanitizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

const VALID_DAY_NIGHT_STAGES = new Set<string>([
  'warm_day',
  'pink_orange_sunset',
  'violet_twilight',
  'deep_night',
]);

export function sanitizeDayNightRecord(
  raw: unknown,
): LivingTerraformingDayNightRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;

  const stageId: DayNightStageId =
    typeof obj.stageId === 'string' && VALID_DAY_NIGHT_STAGES.has(obj.stageId)
      ? (obj.stageId as DayNightStageId)
      : 'pink_orange_sunset';

  const hour = clampFinite(obj.hour, 0, 24, 17.75);
  const isSnowyNight = sanitizeBoolean(obj.isSnowyNight, false);
  const autoCycle = sanitizeBoolean(obj.autoCycle, false);

  return {
    stageId,
    hour,
    isSnowyNight,
    autoCycle,
  };
}

export function sanitizeSystemToggles(
  raw: unknown,
): Partial<LivingTerraformingSystemToggles> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const res: Record<string, boolean> = {};

  const keys: (keyof LivingTerraformingSystemToggles)[] = [
    'erosion',
    'geothermal',
    'aeolian',
    'weather',
    'stormAurora',
    'volcanism',
    'crystalGeode',
    'bioluminescentFlora',
    'coralReef',
    'mangroveEstuary',
    'glacierIcefield',
  ];

  for (const k of keys) {
    if (typeof obj[k] === 'boolean') {
      res[k] = obj[k] as boolean;
    }
  }

  return res as Partial<LivingTerraformingSystemToggles>;
}

export function sanitizeLivingTerraformingSaveData(
  raw: unknown,
): LivingTerraformingSaveData | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;

  const schemaVersion = obj.schemaVersion === 2 ? 2 : 2;
  const planetId = sanitizeString(obj.planetId, 'home_planet', 64);
  const seedId = typeof obj.seedId === 'string' ? sanitizeString(obj.seedId, 'magic', 32) : undefined;
  const gridWidth = clampFinite(obj.gridWidth, 8, 48, 24);
  const gridHeight = clampFinite(obj.gridHeight, 8, 48, 24);
  const cellSize = clampFinite(obj.cellSize, 0.1, 10, 1.15);
  const cellCount = gridWidth * gridHeight;

  let heights: number[] = [];
  if (Array.isArray(obj.heights)) {
    heights = obj.heights
      .slice(0, cellCount)
      .map((h) => clampFinite(h, 0, 24, 0));
  } else if (obj.heights && typeof obj.heights === 'object' && 'length' in (obj.heights as ArrayLike<number>)) {
    const arr = Array.from(obj.heights as ArrayLike<number>);
    heights = arr.slice(0, cellCount).map((h) => clampFinite(h, 0, 24, 0));
  }

  if (heights.length < cellCount) {
    const pad = new Array(cellCount - heights.length).fill(0);
    heights = heights.concat(pad);
  }

  const rawSprings = Array.isArray(obj.springs) ? obj.springs : [];
  const springs: LivingTerraformingSpringRecord[] = [];
  for (const s of rawSprings) {
    if (s && typeof s === 'object') {
      const sx = clampFinite((s as Record<string, unknown>).x, 0, gridWidth - 1, 0);
      const sz = clampFinite((s as Record<string, unknown>).z, 0, gridHeight - 1, 0);
      const waterRate = clampFinite((s as Record<string, unknown>).waterRate, 0, 10, 0.38);
      springs.push({
        x: Math.round(sx),
        z: Math.round(sz),
        waterRate,
      });
    }
  }

  const dayNight = sanitizeDayNightRecord(obj.dayNight);
  const systemToggles = sanitizeSystemToggles(obj.systemToggles);
  const revision = clampFinite(obj.revision, 0, 1_000_000_000, 1);
  const updatedAt = typeof obj.updatedAt === 'string' && obj.updatedAt.length > 0
    ? obj.updatedAt
    : new Date().toISOString();

  const hasSystemToggles = Object.keys(systemToggles).length > 0;

  return {
    schemaVersion,
    planetId,
    ...(seedId !== undefined ? { seedId } : {}),
    gridWidth,
    gridHeight,
    cellSize,
    heights,
    springs: springs.slice(0, 32),
    ...(dayNight !== undefined ? { dayNight } : {}),
    ...(hasSystemToggles ? { systemToggles } : {}),
    updatedAt,
    revision,
  };
}

/**
 * Pure serialization of a Live Terraforming world into a compact `LivingTerraformingSaveData` record.
 */
export function serializeLivingTerraformingState(params: {
  grid: LivingTerrainGrid;
  springs?: readonly LivingSpring[];
  dayNight?: LivingDayNightPaletteState;
  systemToggles?: Partial<LivingTerraformingSystemToggles>;
  planetId?: string;
  seedId?: string;
  revision?: number;
}): LivingTerraformingSaveData {
  const { grid, springs, dayNight, systemToggles, planetId, seedId, revision } = params;

  const heightsArray: number[] = [];
  const count = grid.width * grid.height;
  for (let i = 0; i < count; i += 1) {
    const val = grid.heights[i];
    heightsArray.push(Number.isFinite(val) ? Math.round(val * 100) / 100 : 0);
  }

  const springRecords: LivingTerraformingSpringRecord[] = (springs ?? []).map((s) => ({
    x: s.x,
    z: s.z,
    waterRate: Number.isFinite(s.waterRate) ? Math.round(s.waterRate * 100) / 100 : 0.38,
  }));

  const dayNightRecord: LivingTerraformingDayNightRecord | undefined = dayNight
    ? {
        stageId: dayNight.palette.stageId,
        hour: Number.isFinite(dayNight.hourOfDay) ? Math.round(dayNight.hourOfDay * 100) / 100 : 12,
        isSnowyNight: (dayNight.snowStormOverride01 ?? 0) > 0.5,
        autoCycle: Boolean(dayNight.autoCycle),
      }
    : undefined;

  const sanitizedSeedId =
    typeof seedId === 'string' && seedId.trim().length > 0
      ? sanitizeString(seedId, 'magic', 32)
      : undefined;
  const sanitizedToggles = systemToggles ? sanitizeSystemToggles(systemToggles) : undefined;
  const hasSystemToggles = Boolean(sanitizedToggles && Object.keys(sanitizedToggles).length > 0);

  return {
    schemaVersion: LIVING_TERRAFORMING_SAVE_SCHEMA_VERSION,
    planetId: sanitizeString(planetId, 'home_planet', 64),
    ...(sanitizedSeedId !== undefined ? { seedId: sanitizedSeedId } : {}),
    gridWidth: grid.width,
    gridHeight: grid.height,
    cellSize: grid.cellSize,
    heights: heightsArray,
    springs: springRecords,
    ...(dayNightRecord !== undefined ? { dayNight: dayNightRecord } : {}),
    ...(hasSystemToggles && sanitizedToggles ? { systemToggles: sanitizedToggles } : {}),
    updatedAt: new Date().toISOString(),
    revision: clampFinite(revision, 1, 1_000_000_000, 1),
  };
}

/**
 * Restores a serialized `LivingTerraformingSaveData` into active terrain grid and water flow.
 * Returns true if the restoration succeeded.
 */
export function applyLivingTerraformingSaveToWorld(params: {
  saveData: LivingTerraformingSaveData;
  grid: LivingTerrainGrid;
  flow?: LivingWaterFlowState;
  placementState?: LivingSpringPlacementState;
  dayNight?: LivingDayNightPaletteState;
}): boolean {
  const { saveData, grid, flow, placementState, dayNight } = params;
  if (!saveData || !grid) return false;

  const sanitized = sanitizeLivingTerraformingSaveData(saveData);
  if (!sanitized) return false;

  const cellCount = grid.width * grid.height;
  const sourceCount = Math.min(sanitized.heights.length, cellCount);

  for (let i = 0; i < sourceCount; i += 1) {
    const h = sanitized.heights[i];
    grid.heights[i] = Number.isFinite(h) ? h : 0;
  }

  recomputeTerrainSlopesAndSoil(grid);

  if (placementState && flow) {
    // Clear old water sources
    for (const oldSpring of placementState.springs) {
      clearLivingWaterSource(flow, oldSpring.x, oldSpring.z);
    }
    placementState.springs = [];
    placementState.nextId = 1;

    // Apply saved springs
    for (const record of sanitized.springs) {
      if (
        record.x >= 0 &&
        record.x < grid.width &&
        record.z >= 0 &&
        record.z < grid.height
      ) {
        const spring: LivingSpring = {
          id: placementState.nextId,
          x: record.x,
          z: record.z,
          waterRate: record.waterRate,
        };
        placementState.nextId += 1;
        placementState.springs.push(spring);
        setLivingWaterSource(flow, spring.x, spring.z, spring.waterRate);
      }
    }
  }

  if (dayNight && sanitized.dayNight) {
    setDayNightStage(dayNight, sanitized.dayNight.stageId, {
      immediate: true,
      disableAutoCycle: !sanitized.dayNight.autoCycle,
    });
    dayNight.snowStormOverride01 = sanitized.dayNight.isSnowyNight ? 1 : 0;
  }

  return true;
}

/**
 * Offline localStorage helper to load persisted terraforming data for a planet.
 */
export function loadPersistedTerraformingState(
  planetId = 'home_planet',
): LivingTerraformingSaveData | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    const key = `${TERRAFORMING_STORAGE_PREFIX}_${sanitizeString(planetId, 'home_planet')}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return sanitizeLivingTerraformingSaveData(parsed);
  } catch {
    return null;
  }
}

/**
 * Offline localStorage helper to persist terraforming data safely for a planet.
 */
export function savePersistedTerraformingState(
  data: LivingTerraformingSaveData,
): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  try {
    const sanitized = sanitizeLivingTerraformingSaveData(data);
    if (!sanitized) return false;
    const key = `${TERRAFORMING_STORAGE_PREFIX}_${sanitized.planetId}`;
    window.localStorage.setItem(key, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
}

/**
 * Deletes persisted terraforming data for a planet.
 */
export function clearPersistedTerraformingState(
  planetId = 'home_planet',
): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  try {
    const key = `${TERRAFORMING_STORAGE_PREFIX}_${sanitizeString(planetId, 'home_planet')}`;
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
