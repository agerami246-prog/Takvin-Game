/**
 * @file skyIslandDistrictFactory.ts
 * @description Shared pure, deterministic, Zero-Allocation state/synergy engine factory
 * for Sky Island Roadmap 4 phases (Waves 3–10, Phases 11–50 / Global 141–180).
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Strict `schemaVersion: 2` compatibility and `saveId`-scoped localStorage isolation.
 * - Anti soft-lock guarantee: effective efficiency never drops below `0.6`.
 * - Deterministic rounding (4 decimal places) to prevent IEEE-754 drift.
 */

import {
  SKY_ISLAND_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
  SKY_ISLAND_STABILITY_WARNING_THRESHOLD,
  SKY_ISLAND_STATE_CHANGE_EVENT,
  type SkyIslandResourceCost,
  type SkyIslandSaveLike,
} from './skyIslandCoreEngine';

export interface SkyIslandDistrictModePreset<TMode extends string = string> {
  readonly id: string;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly loreNoteFa: string;
  readonly tradeBonusRatio: number;
  readonly energyBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  readonly wearPerTick: number;
}

export interface SkyIslandDistrictConfig<TMode extends string = string> {
  readonly phaseNumber: number;
  readonly globalPhaseNumber: number;
  readonly waveNumber: number;
  readonly districtId: string;
  readonly storagePrefix: string;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly loreSummaryFa: string;
  readonly defaultMode: TMode;
  readonly modeOrder: readonly TMode[];
  readonly presets: Readonly<Record<TMode, SkyIslandDistrictModePreset<TMode>>>;
  readonly buildCost: Readonly<SkyIslandResourceCost>;
  readonly maintenanceCost: Readonly<SkyIslandResourceCost>;
  readonly minMainHouseLevel?: number;
  readonly maxLevel?: number;
  readonly synergyBonusPerMatch: number;
}

export interface SkyIslandDistrictState<TMode extends string = string> {
  readonly isConstructed: boolean;
  readonly mode: TMode;
  readonly integrityPercent: number;
  readonly level: number;
  readonly constructedAt: number | null;
  readonly lastUpdatedAt: number;
  readonly totalMaintenances: number;
}

export interface SkyIslandDistrictSnapshot<TMode extends string = string> {
  readonly districtId: string;
  readonly phaseNumber: number;
  readonly globalPhaseNumber: number;
  readonly isUnlocked: boolean;
  readonly isConstructed: boolean;
  readonly mode: TMode;
  readonly integrityPercent: number;
  readonly level: number;
  readonly maxLevel: number;
  readonly efficiencyFactor: number;
  readonly synergyMultiplier: number;
  readonly tradeBonusRatio: number;
  readonly energyBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  readonly needsMaintenance: boolean;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function normalizeSkyIslandSaveId(saveId: string | null | undefined): string {
  const trimmed = typeof saveId === 'string' ? saveId.trim() : '';
  return trimmed.length > 0 ? trimmed : 'default';
}

export function getDistrictStorageKey(storagePrefix: string, saveId: string | null | undefined): string {
  return `${storagePrefix}${normalizeSkyIslandSaveId(saveId)}`;
}

export function createDefaultDistrictState<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  nowMs = 0,
): SkyIslandDistrictState<TMode> {
  return {
    isConstructed: false,
    mode: config.defaultMode,
    integrityPercent: 100,
    level: 1,
    constructedAt: null,
    lastUpdatedAt: Number.isFinite(nowMs) ? nowMs : 0,
    totalMaintenances: 0,
  };
}

export function sanitizeDistrictState<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  raw: unknown,
): SkyIslandDistrictState<TMode> {
  const fallback = createDefaultDistrictState(config);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const modeRaw = typeof obj.mode === 'string' ? (obj.mode as TMode) : config.defaultMode;
  const validMode = config.modeOrder.includes(modeRaw) ? modeRaw : config.defaultMode;
  const maxLv = config.maxLevel ?? 1;
  return {
    isConstructed: Boolean(obj.isConstructed),
    mode: validMode,
    integrityPercent: Math.round(clampFinite(obj.integrityPercent, 0, 100, 100)),
    level: Math.round(clampFinite(obj.level, 1, maxLv, 1)),
    constructedAt:
      typeof obj.constructedAt === 'number' && Number.isFinite(obj.constructedAt)
        ? obj.constructedAt
        : null,
    lastUpdatedAt: clampFinite(obj.lastUpdatedAt, 0, Number.MAX_SAFE_INTEGER, 0),
    totalMaintenances: Math.floor(clampFinite(obj.totalMaintenances, 0, 1_000_000, 0)),
  };
}

function getSafeStorage(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) {
  if (storage) return storage;
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

function emitSkyIslandStateChanged(saveId: string): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(
        new CustomEvent(SKY_ISLAND_STATE_CHANGE_EVENT, {
          detail: { saveId: normalizeSkyIslandSaveId(saveId) },
        }),
      );
    } catch {
      // Non-browser environment; ignore safely.
    }
  }
}

export function loadDistrictState<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  saveId: string | null | undefined,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): SkyIslandDistrictState<TMode> {
  const store = getSafeStorage(storage);
  if (!store) return createDefaultDistrictState(config);
  try {
    const raw = store.getItem(getDistrictStorageKey(config.storagePrefix, saveId));
    if (!raw) return createDefaultDistrictState(config);
    return sanitizeDistrictState(config, JSON.parse(raw));
  } catch {
    return createDefaultDistrictState(config);
  }
}

export function saveDistrictState<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  saveId: string | null | undefined,
  state: SkyIslandDistrictState<TMode>,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): SkyIslandDistrictState<TMode> {
  const sanitized = sanitizeDistrictState(config, state);
  const store = getSafeStorage(storage);
  if (store) {
    try {
      store.setItem(getDistrictStorageKey(config.storagePrefix, saveId), JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors gracefully.
    }
  }
  emitSkyIslandStateChanged(normalizeSkyIslandSaveId(saveId));
  return sanitized;
}

export function clearDistrictState<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  saveId: string | null | undefined,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): void {
  const store = getSafeStorage(storage);
  if (store) {
    try {
      store.removeItem(getDistrictStorageKey(config.storagePrefix, saveId));
    } catch {
      // Ignore storage errors gracefully.
    }
  }
  emitSkyIslandStateChanged(normalizeSkyIslandSaveId(saveId));
}

export function constructDistrict<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  saveId: string | null | undefined,
  nowMs = Date.now(),
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): SkyIslandDistrictState<TMode> {
  const current = loadDistrictState(config, saveId, storage);
  if (current.isConstructed) return current;
  return saveDistrictState(
    config,
    saveId,
    {
      ...current,
      isConstructed: true,
      integrityPercent: 100,
      level: Math.max(1, current.level),
      constructedAt: nowMs,
      lastUpdatedAt: nowMs,
    },
    storage,
  );
}

export function setDistrictMode<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  saveId: string | null | undefined,
  mode: TMode,
  nowMs = Date.now(),
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): SkyIslandDistrictState<TMode> {
  const current = loadDistrictState(config, saveId, storage);
  const validMode = config.modeOrder.includes(mode) ? mode : current.mode;
  return saveDistrictState(
    config,
    saveId,
    { ...current, mode: validMode, lastUpdatedAt: nowMs },
    storage,
  );
}

export function maintainDistrict<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  saveId: string | null | undefined,
  nowMs = Date.now(),
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): SkyIslandDistrictState<TMode> {
  const current = loadDistrictState(config, saveId, storage);
  if (!current.isConstructed) return current;
  return saveDistrictState(
    config,
    saveId,
    {
      ...current,
      integrityPercent: 100,
      totalMaintenances: current.totalMaintenances + 1,
      lastUpdatedAt: nowMs,
    },
    storage,
  );
}

export function upgradeDistrictLevel<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  saveId: string | null | undefined,
  nowMs = Date.now(),
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): SkyIslandDistrictState<TMode> {
  const current = loadDistrictState(config, saveId, storage);
  const maxLv = config.maxLevel ?? 1;
  if (!current.isConstructed || current.level >= maxLv) return current;
  return saveDistrictState(
    config,
    saveId,
    {
      ...current,
      level: Math.min(maxLv, current.level + 1),
      integrityPercent: 100,
      lastUpdatedAt: nowMs,
    },
    storage,
  );
}

export function tickDistrictIntegrity<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  state: SkyIslandDistrictState<TMode>,
  ticks = 1,
  nowMs = Date.now(),
): SkyIslandDistrictState<TMode> {
  const safe = sanitizeDistrictState(config, state);
  if (!safe.isConstructed) return safe;
  const preset = config.presets[safe.mode];
  const delta = clampFinite(ticks, 0, 1000, 0) * preset.wearPerTick;
  return {
    ...safe,
    integrityPercent: Math.round(clampFinite(safe.integrityPercent - delta, 0, 100, 100)),
    lastUpdatedAt: nowMs,
  };
}

export function computeDistrictSnapshot<TMode extends string>(
  config: SkyIslandDistrictConfig<TMode>,
  save: SkyIslandSaveLike | null | undefined,
  state: SkyIslandDistrictState<TMode> | null | undefined,
  prereqBuiltCount: number,
  requiredPrereqCount: number,
): SkyIslandDistrictSnapshot<TMode> {
  const safe = sanitizeDistrictState(config, state);
  const minHouse = config.minMainHouseLevel ?? SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
  const houseLevel = Number(save?.houseUpgradeLevel ?? save?.planet?.level ?? 1);
  const safePrereqBuilt = Math.max(0, Math.floor(clampFinite(prereqBuiltCount, 0, 50, 0)));
  const isUnlocked = houseLevel >= minHouse && safePrereqBuilt >= requiredPrereqCount;

  const preset = config.presets[safe.mode];
  const maxLv = config.maxLevel ?? 1;
  const levelScale = 1 + (safe.level - 1) * 0.14;
  const rawEfficiency =
    SKY_ISLAND_MIN_EFFICIENCY_FLOOR +
    (1 - SKY_ISLAND_MIN_EFFICIENCY_FLOOR) * (safe.integrityPercent / 100);
  const efficiencyFactor = safe.isConstructed
    ? round4(Math.max(SKY_ISLAND_MIN_EFFICIENCY_FLOOR, Math.min(1, rawEfficiency)))
    : 0;
  const synergyMultiplier = safe.isConstructed
    ? round4(1 + safePrereqBuilt * config.synergyBonusPerMatch)
    : 1;
  const factor = safe.isConstructed ? efficiencyFactor * synergyMultiplier * levelScale : 0;

  return {
    districtId: config.districtId,
    phaseNumber: config.phaseNumber,
    globalPhaseNumber: config.globalPhaseNumber,
    isUnlocked,
    isConstructed: safe.isConstructed,
    mode: safe.mode,
    integrityPercent: safe.integrityPercent,
    level: safe.level,
    maxLevel: maxLv,
    efficiencyFactor,
    synergyMultiplier,
    tradeBonusRatio: round4(preset.tradeBonusRatio * factor),
    energyBonusRatio: round4(preset.energyBonusRatio * factor),
    wisdomBonusRatio: round4(preset.wisdomBonusRatio * factor),
    resilienceBonusRatio: round4(preset.resilienceBonusRatio * factor),
    needsMaintenance:
      safe.isConstructed && safe.integrityPercent <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD,
  };
}
