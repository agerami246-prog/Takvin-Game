/**
 * @file iranShahrSaveEngine.ts
 * @description Pure deterministic engine for saving and loading Iran-Shahr planet progress,
 * monuments, solved literary pieces, seven labors, and plunder (Roadmap 3, Phases 5 & 7).
 * Fully offline-first, schemaVersion: 2 compatible, zero side effects on import.
 */

export interface IranShahrGatheredPlunder {
  gold: number;
  energy: number;
  stone: number;
  rareRelics: string[];
}

export interface IranShahrSaveData {
  readonly schemaVersion: 2;
  unlockedMonuments: Record<string, boolean>;
  solvedLiteraryPieces: Record<string, boolean>;
  sevenLaborsProgress: number; // 0 to 7
  gatheredPlunder: IranShahrGatheredPlunder;
  lastUpdatedTimestamp: number;
}

export interface IranShahrMonumentCost {
  gold: number;
  energy: number;
  stone: number;
}

export interface IranShahrMonumentBuildResult {
  ok: boolean;
  reason: 'built' | 'already_built' | 'insufficient_resources' | 'invalid_input';
  messageFa: string;
  nextSave: IranShahrSaveData;
}

export const IRANSHAHR_SAVE_SCHEMA_VERSION = 2 as const;
export const IRANSHAHR_SAVE_STORAGE_KEY = 'takvin_iran_shahr_save_v2';
export const IRANSHAHR_STATE_CHANGE_EVENT = 'takvin:iranshahr-state-change';

let activeIranShahrSaveId: string | null = null;

export function sanitizeIranShahrSaveId(saveId?: string | null): string | null {
  if (typeof saveId !== 'string') return null;
  const trimmed = saveId.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, 128);
}

export function setActiveIranShahrSaveId(saveId?: string | null): void {
  activeIranShahrSaveId = sanitizeIranShahrSaveId(saveId);
}

export function getActiveIranShahrSaveId(): string | null {
  return activeIranShahrSaveId;
}

export function resolveIranShahrScopedStorageKey(
  baseKey: string,
  saveId?: string | null,
): string {
  const effectiveSaveId =
    saveId === undefined ? activeIranShahrSaveId : sanitizeIranShahrSaveId(saveId);
  if (!effectiveSaveId) {
    return baseKey;
  }
  return `${baseKey}_${effectiveSaveId}`;
}

export function getIranShahrSaveStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(IRANSHAHR_SAVE_STORAGE_KEY, saveId);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function getInitialIranShahrSaveData(): IranShahrSaveData {
  return {
    schemaVersion: IRANSHAHR_SAVE_SCHEMA_VERSION,
    unlockedMonuments: {},
    solvedLiteraryPieces: {},
    sevenLaborsProgress: 0,
    gatheredPlunder: {
      gold: 500,
      energy: 200,
      stone: 800,
      rareRelics: ['simorgh_feather_token'],
    },
    lastUpdatedTimestamp: Date.now(),
  };
}

export function serializeIranShahrSave(data?: Partial<IranShahrSaveData> | null): string {
  const safeData = isPlainObject(data) ? (data as Partial<IranShahrSaveData>) : {};
  const rawUnlocked = isPlainObject(safeData.unlockedMonuments)
    ? safeData.unlockedMonuments
    : {};
  const unlockedMonuments: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rawUnlocked)) {
    if (typeof k === 'string' && Boolean(v)) {
      unlockedMonuments[k] = true;
    }
  }

  const rawSolved = isPlainObject(safeData.solvedLiteraryPieces)
    ? safeData.solvedLiteraryPieces
    : {};
  const solvedLiteraryPieces: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rawSolved)) {
    if (typeof k === 'string' && Boolean(v)) {
      solvedLiteraryPieces[k] = true;
    }
  }

  const rawPlunder = isPlainObject(safeData.gatheredPlunder) ? safeData.gatheredPlunder : undefined;

  const cleanData: IranShahrSaveData = {
    schemaVersion: IRANSHAHR_SAVE_SCHEMA_VERSION,
    unlockedMonuments,
    solvedLiteraryPieces,
    sevenLaborsProgress: Number.isFinite(safeData.sevenLaborsProgress)
      ? Math.max(0, Math.min(7, Math.floor(Number(safeData.sevenLaborsProgress))))
      : 0,
    gatheredPlunder: {
      gold: Number.isFinite(rawPlunder?.gold)
        ? Math.max(0, Number(rawPlunder?.gold))
        : 500,
      energy: Number.isFinite(rawPlunder?.energy)
        ? Math.max(0, Number(rawPlunder?.energy))
        : 200,
      stone: Number.isFinite(rawPlunder?.stone)
        ? Math.max(0, Number(rawPlunder?.stone))
        : 800,
      rareRelics: Array.isArray(rawPlunder?.rareRelics)
        ? Array.from(
            new Set(
              rawPlunder.rareRelics.filter((r: unknown): r is string => typeof r === 'string'),
            ),
          )
        : ['simorgh_feather_token'],
    },
    lastUpdatedTimestamp: Number.isFinite(safeData.lastUpdatedTimestamp)
      ? Number(safeData.lastUpdatedTimestamp)
      : Date.now(),
  };
  return JSON.stringify(cleanData);
}

export function deserializeIranShahrSave(rawJsonOrObj: unknown): IranShahrSaveData {
  const fallback = getInitialIranShahrSaveData();
  if (!rawJsonOrObj) {
    return fallback;
  }

  let parsed: unknown = rawJsonOrObj;
  if (typeof rawJsonOrObj === 'string') {
    try {
      parsed = JSON.parse(rawJsonOrObj);
    } catch {
      return fallback;
    }
  }

  if (!isPlainObject(parsed)) {
    return fallback;
  }

  const schemaVersion = Number.isFinite(parsed.schemaVersion) ? Number(parsed.schemaVersion) : 2;
  if (schemaVersion < 1) {
    return fallback;
  }

  const unlockedMonuments: Record<string, boolean> = {};
  if (isPlainObject(parsed.unlockedMonuments)) {
    for (const [k, v] of Object.entries(parsed.unlockedMonuments)) {
      if (typeof k === 'string' && Boolean(v)) {
        unlockedMonuments[k] = true;
      }
    }
  }

  const solvedLiteraryPieces: Record<string, boolean> = {};
  if (isPlainObject(parsed.solvedLiteraryPieces)) {
    for (const [k, v] of Object.entries(parsed.solvedLiteraryPieces)) {
      if (typeof k === 'string' && Boolean(v)) {
        solvedLiteraryPieces[k] = true;
      }
    }
  }

  const rawLabors = Number(parsed.sevenLaborsProgress);
  const sevenLaborsProgress = Number.isFinite(rawLabors)
    ? Math.max(0, Math.min(7, Math.floor(rawLabors)))
    : 0;

  const rawPlunder = isPlainObject(parsed.gatheredPlunder) ? parsed.gatheredPlunder : {};
  const gold = Number.isFinite(rawPlunder.gold)
    ? Math.max(0, Number(rawPlunder.gold))
    : fallback.gatheredPlunder.gold;
  const energy = Number.isFinite(rawPlunder.energy)
    ? Math.max(0, Number(rawPlunder.energy))
    : fallback.gatheredPlunder.energy;
  const stone = Number.isFinite(rawPlunder.stone)
    ? Math.max(0, Number(rawPlunder.stone))
    : fallback.gatheredPlunder.stone;
  const rareRelics = Array.isArray(rawPlunder.rareRelics)
    ? Array.from(
        new Set(rawPlunder.rareRelics.filter((r: unknown): r is string => typeof r === 'string')),
      )
    : [...fallback.gatheredPlunder.rareRelics];

  const timestamp = Number.isFinite(parsed.lastUpdatedTimestamp)
    ? Number(parsed.lastUpdatedTimestamp)
    : Date.now();

  return {
    schemaVersion: 2,
    unlockedMonuments,
    solvedLiteraryPieces,
    sevenLaborsProgress,
    gatheredPlunder: {
      gold,
      energy,
      stone,
      rareRelics,
    },
    lastUpdatedTimestamp: timestamp,
  };
}

export function loadIranShahrSaveFromStorage(saveId?: string | null): IranShahrSaveData {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const storageKey = getIranShahrSaveStorageKey(saveId);
      const stored = window.localStorage.getItem(storageKey);
      if (stored) {
        return deserializeIranShahrSave(stored);
      }
    }
  } catch {
    // fallback
  }
  return getInitialIranShahrSaveData();
}

export function persistIranShahrSaveToStorage(
  save: IranShahrSaveData,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const storageKey = getIranShahrSaveStorageKey(saveId);
      window.localStorage.setItem(storageKey, serializeIranShahrSave(save));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: save }));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function unlockIranShahrMonumentInSave(
  save: IranShahrSaveData,
  monumentId: string,
): IranShahrSaveData {
  if (!save || !monumentId || typeof monumentId !== 'string') {
    return save || getInitialIranShahrSaveData();
  }
  return {
    ...save,
    unlockedMonuments: {
      ...save.unlockedMonuments,
      [monumentId]: true,
    },
    lastUpdatedTimestamp: Date.now(),
  };
}

/**
 * تراکنش اتمیک احداث بنا: بررسی تکراری نبودن، بررسی موجودی، کسر هزینه و ثبت بنا در یک گام.
 */
export function buildIranShahrMonumentInSave(
  save: IranShahrSaveData,
  monumentId: string,
  cost: IranShahrMonumentCost,
): IranShahrMonumentBuildResult {
  const safeSave = isPlainObject(save) ? save : getInitialIranShahrSaveData();
  const unlockedMap = isPlainObject(safeSave.unlockedMonuments) ? safeSave.unlockedMonuments : {};
  if (!monumentId || typeof monumentId !== 'string') {
    return {
      ok: false,
      reason: 'invalid_input',
      messageFa: 'شناسه بنا نامعتبر است.',
      nextSave: safeSave,
    };
  }
  if (unlockedMap[monumentId]) {
    return {
      ok: false,
      reason: 'already_built',
      messageFa: 'این بنا پیش‌تر در ایران‌شهر احداث شده است.',
      nextSave: safeSave,
    };
  }

  const goldCost = Number.isFinite(cost?.gold) ? Math.max(0, Math.floor(cost.gold)) : 0;
  const energyCost = Number.isFinite(cost?.energy) ? Math.max(0, Math.floor(cost.energy)) : 0;
  const stoneCost = Number.isFinite(cost?.stone) ? Math.max(0, Math.floor(cost.stone)) : 0;

  const rawPlunder = isPlainObject(safeSave.gatheredPlunder)
    ? safeSave.gatheredPlunder
    : getInitialIranShahrSaveData().gatheredPlunder;
  const gold = Number.isFinite(rawPlunder.gold) ? Math.max(0, rawPlunder.gold) : 0;
  const energy = Number.isFinite(rawPlunder.energy) ? Math.max(0, rawPlunder.energy) : 0;
  const stone = Number.isFinite(rawPlunder.stone) ? Math.max(0, rawPlunder.stone) : 0;

  if (gold < goldCost || energy < energyCost || stone < stoneCost) {
    return {
      ok: false,
      reason: 'insufficient_resources',
      messageFa: 'منابع خزانه (طلا، انرژی یا سنگ) برای احداث این بنا کافی نیست.',
      nextSave: safeSave,
    };
  }

  const nextSave: IranShahrSaveData = {
    ...safeSave,
    schemaVersion: IRANSHAHR_SAVE_SCHEMA_VERSION,
    unlockedMonuments: {
      ...unlockedMap,
      [monumentId]: true,
    },
    gatheredPlunder: {
      ...rawPlunder,
      gold: gold - goldCost,
      energy: energy - energyCost,
      stone: stone - stoneCost,
      rareRelics: Array.isArray(rawPlunder.rareRelics) ? [...rawPlunder.rareRelics] : [],
    },
    lastUpdatedTimestamp: Date.now(),
  };

  return {
    ok: true,
    reason: 'built',
    messageFa: 'بنا با موفقیت احداث شد و اثر آن در ایران‌شهر فعال گردید!',
    nextSave,
  };
}

export function solveIranShahrLiteraryInSave(
  save: IranShahrSaveData,
  literaryId: string,
): IranShahrSaveData {
  if (!save || !literaryId || typeof literaryId !== 'string') {
    return save || getInitialIranShahrSaveData();
  }
  return {
    ...save,
    solvedLiteraryPieces: {
      ...save.solvedLiteraryPieces,
      [literaryId]: true,
    },
    lastUpdatedTimestamp: Date.now(),
  };
}

export function updateSevenLaborsInSave(
  save: IranShahrSaveData,
  progress: number,
): IranShahrSaveData {
  if (!save) {
    return getInitialIranShahrSaveData();
  }
  const safeProgress = Number.isFinite(progress)
    ? Math.max(0, Math.min(7, Math.floor(Number(progress))))
    : save.sevenLaborsProgress;
  return {
    ...save,
    sevenLaborsProgress: safeProgress,
    lastUpdatedTimestamp: Date.now(),
  };
}

export function addPlunderInSave(
  save: IranShahrSaveData,
  plunderDelta: Partial<IranShahrGatheredPlunder>,
): IranShahrSaveData {
  if (!save) {
    return getInitialIranShahrSaveData();
  }
  const goldDelta = Number.isFinite(plunderDelta?.gold) ? Number(plunderDelta.gold) : 0;
  const energyDelta = Number.isFinite(plunderDelta?.energy) ? Number(plunderDelta.energy) : 0;
  const stoneDelta = Number.isFinite(plunderDelta?.stone) ? Number(plunderDelta.stone) : 0;
  const newRelics = Array.isArray(plunderDelta?.rareRelics)
    ? plunderDelta.rareRelics.filter((r: unknown): r is string => typeof r === 'string')
    : [];

  const existingRelicsSet = new Set(save.gatheredPlunder.rareRelics);
  for (const r of newRelics) {
    existingRelicsSet.add(r);
  }

  return {
    ...save,
    gatheredPlunder: {
      gold: Math.max(0, save.gatheredPlunder.gold + goldDelta),
      energy: Math.max(0, save.gatheredPlunder.energy + energyDelta),
      stone: Math.max(0, save.gatheredPlunder.stone + stoneDelta),
      rareRelics: Array.from(existingRelicsSet),
    },
    lastUpdatedTimestamp: Date.now(),
  };
}
