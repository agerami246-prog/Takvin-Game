/**
 * Pure, deterministic, SSR/test-safe engine for live burial ceremonies,
 * ancestral memorials, and direct soul reincarnation inside CityCemetery3D.
 *
 * Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - All numeric inputs guarded with `Number.isFinite` and safely clamped.
 * - Strict `saveId` isolation for localStorage persistence and `clearSaveLocalCaches` integration.
 * - Compatible with `schemaVersion: 2` (all persisted fields optional with safe defaults).
 * - Zero-allocation ceremony timeline advancement (`advanceCeremonyTimelineInPlace`).
 */

import type { DeceasedSoulRecord } from './creatureLifecycleEngine';

export const CEMETERY_CEREMONY_STORAGE_PREFIX = 'takvin_cemetery_ceremony_v1_' as const;
export const CEMETERY_CEREMONY_SCHEMA_VERSION = 2 as const;

export const GRAND_HEROIC_GOLD_COST = 60;
export const REINCARNATION_ESSENCE_COST = 15;
export const SOFT_LOCK_FLOOR_ESSENCE_GRANT = 6;
export const PEACEFUL_RITUAL_ESSENCE_BASE = 8;
export const GRAND_HEROIC_ESSENCE_MULTIPLIER = 2;
export const PEACEFUL_RITUAL_MORALE_BOOST = 4;
export const GRAND_HEROIC_MORALE_BOOST = 9;
export const REINCARNATION_MORALE_BOOST = 6;
export const REINCARNATION_POPULATION_BONUS = 2;
export const REINCARNATION_HERO_POWER_BONUS = 5;
export const MAX_MEMORIALS = 120;
export const MAX_DECEASED_QUEUE = 60;

export type CeremonyPhase =
  | 'idle'
  | 'procession'
  | 'burial'
  | 'ascension'
  | 'completed';

export type CeremonyRitualId =
  | 'peaceful_lantern'
  | 'grand_heroic'
  | 'soul_reincarnation';

export interface CeremonyRitualSpec {
  readonly id: CeremonyRitualId;
  readonly titleFa: string;
  readonly buttonLabelFa: string;
  readonly shortDescFa: string;
  readonly goldCost: number;
  readonly essenceCost: number;
  readonly baseEssenceReward: number;
  readonly moraleBoostPct: number;
  readonly populationBonus: number;
  readonly heroPowerBonus: number;
  readonly isRadiantMemorial: boolean;
}

export interface MemorialEntry {
  readonly id: string;
  readonly nameFa: string;
  readonly ritualId: CeremonyRitualId;
  readonly radiant: boolean;
  readonly gameDay: number;
  readonly essenceExtracted: number;
}

export interface CemeteryCeremonyPersistedState {
  readonly schemaVersion: 2;
  readonly saveId: string;
  readonly memorialCount: number;
  readonly radiantMemorialCount: number;
  readonly ceremonyCount: number;
  readonly reincarnationCount: number;
  readonly totalEssenceExtracted: number;
  readonly deceasedQueue: readonly DeceasedSoulRecord[];
  readonly memorials: readonly MemorialEntry[];
  readonly lastRitualId: CeremonyRitualId | null;
  readonly lastRitualDay: number;
}

export interface CeremonyPhaseDurations {
  readonly processionSec: number;
  readonly burialSec: number;
  readonly ascensionSec: number;
}

export const DEFAULT_CEREMONY_DURATIONS: CeremonyPhaseDurations = Object.freeze({
  processionSec: 3.4,
  burialSec: 2.2,
  ascensionSec: 2.6,
});

/** Mutable pre-allocated struct for strictly zero-allocation `useFrame` ticking. */
export interface CeremonyTimelineState {
  phase: CeremonyPhase;
  ritualId: CeremonyRitualId;
  elapsedSec: number;
  phaseDurationSec: number;
  /** Progress inside the current phase (0..1). */
  phaseProgress: number;
  /** Overall normalized progress across procession -> burial -> ascension (0..1). */
  overallProgress: number;
  /** True on the exact tick the timeline enters `burial` (used to trigger muted-aware SFX). */
  justEnteredBurial: boolean;
  /** True on the exact tick the timeline enters `ascension`. */
  justEnteredAscension: boolean;
  /** True on the exact tick the timeline finishes into `completed`. */
  justCompleted: boolean;
  /** Number of active ticks skipped or shortened when reduced motion is active. */
  reducedMotion: boolean;
}

export interface CeremonyExecutionInput {
  readonly state: CemeteryCeremonyPersistedState;
  readonly ritualId: CeremonyRitualId;
  readonly currentGold: number;
  readonly currentSoulEssence: number;
  readonly currentGameDay: number;
  /** Optional nonce/idempotency key to prevent accidental double-deduction. */
  readonly actionKey?: string;
  /** Optional set/list of already-processed action keys (caller-managed or passed in). */
  readonly processedActionKeys?: ReadonlySet<string> | readonly string[];
  /** Optional deceased soul to prioritize from queue. */
  readonly targetSoulId?: string | null;
}

export interface CeremonyExecutionResult {
  readonly ok: boolean;
  readonly alreadyProcessed: boolean;
  readonly usedSoftLockFloor: boolean;
  readonly reasonCode:
    | 'ok'
    | 'duplicate_action'
    | 'insufficient_gold'
    | 'insufficient_essence'
    | 'invalid_ritual';
  readonly ritualId: CeremonyRitualId;
  readonly nextState: CemeteryCeremonyPersistedState;
  readonly nextGold: number;
  readonly goldSpent: number;
  readonly nextSoulEssence: number;
  readonly essenceSpent: number;
  readonly essenceGained: number;
  readonly moraleBoostPct: number;
  readonly populationBonus: number;
  readonly heroPowerBonus: number;
  readonly honoredSoulNameFa: string;
  readonly messageFa: string;
}

export const CEREMONY_RITUAL_SPECS: Readonly<Record<CeremonyRitualId, CeremonyRitualSpec>> =
  Object.freeze({
    peaceful_lantern: Object.freeze({
      id: 'peaceful_lantern',
      titleFa: 'آیین آرامش و فانوس',
      buttonLabelFa: 'برگزاری تدفین',
      shortDescFa: 'تشییع آرام با فانوس، افزایش روحیه شهر و استخراج پایه جوهر روح',
      goldCost: 0,
      essenceCost: 0,
      baseEssenceReward: PEACEFUL_RITUAL_ESSENCE_BASE,
      moraleBoostPct: PEACEFUL_RITUAL_MORALE_BOOST,
      populationBonus: 0,
      heroPowerBonus: 0,
      isRadiantMemorial: false,
    }),
    grand_heroic: Object.freeze({
      id: 'grand_heroic',
      titleFa: 'آیین باشکوه پهلوانی',
      buttonLabelFa: 'آیین باشکوه',
      shortDescFa: 'فانوس‌های طلایی، ۲ برابر جوهر روح و ثبت یادمان درخشان نیاکان',
      goldCost: GRAND_HEROIC_GOLD_COST,
      essenceCost: 0,
      baseEssenceReward: PEACEFUL_RITUAL_ESSENCE_BASE * GRAND_HEROIC_ESSENCE_MULTIPLIER,
      moraleBoostPct: GRAND_HEROIC_MORALE_BOOST,
      populationBonus: 0,
      heroPowerBonus: 2,
      isRadiantMemorial: true,
    }),
    soul_reincarnation: Object.freeze({
      id: 'soul_reincarnation',
      titleFa: 'آیین عروج و تناسخ',
      buttonLabelFa: 'اجرای تناسخ',
      shortDescFa: 'تبدیل جوهر روح به تولد نسل تازه، رشد جمعیت و افزایش روحیه شهر',
      goldCost: 0,
      essenceCost: REINCARNATION_ESSENCE_COST,
      baseEssenceReward: 0,
      moraleBoostPct: REINCARNATION_MORALE_BOOST,
      populationBonus: REINCARNATION_POPULATION_BONUS,
      heroPowerBonus: REINCARNATION_HERO_POWER_BONUS,
      isRadiantMemorial: true,
    }),
  });

export const CEREMONY_RITUAL_LIST: readonly CeremonyRitualSpec[] = Object.freeze([
  CEREMONY_RITUAL_SPECS.peaceful_lantern,
  CEREMONY_RITUAL_SPECS.grand_heroic,
  CEREMONY_RITUAL_SPECS.soul_reincarnation,
]);

export const CEREMONY_PHASE_LABELS_FA: Readonly<Record<CeremonyPhase, string>> = Object.freeze({
  idle: 'آرامستان آماده برگزاری آیین یادبود است',
  procession: 'در حال تشییع با کاروان فانوس‌ها...',
  burial: 'در حال خاک‌سپاری و افروختن شمع‌ها...',
  ascension: 'عروج جوهر روح به حوضچه تناسخ...',
  completed: 'آیین با برکت نیاکان به پایان رسید',
});

export function getCeremonyRitualSpec(ritualId: CeremonyRitualId): CeremonyRitualSpec {
  return CEREMONY_RITUAL_SPECS[ritualId] ?? CEREMONY_RITUAL_SPECS.peaceful_lantern;
}

export function getCeremonyPhaseLabelFa(phase: CeremonyPhase): string {
  return CEREMONY_PHASE_LABELS_FA[phase] ?? CEREMONY_PHASE_LABELS_FA.idle;
}

function safeFinite(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function safeNonNegInt(value: unknown, fallback = 0, max = 1_000_000_000): number {
  const n = Math.floor(safeFinite(value, fallback));
  if (n < 0) return 0;
  return n > max ? max : n;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function normalizeSaveId(saveId: unknown): string {
  if (typeof saveId !== 'string') return 'default';
  const trimmed = saveId.trim();
  return trimmed.length > 0 ? trimmed : 'default';
}

export function getCemeteryCeremonyStorageKey(saveId: string): string {
  return `${CEMETERY_CEREMONY_STORAGE_PREFIX}${normalizeSaveId(saveId)}`;
}

export function createDefaultCemeteryCeremonyState(
  saveId: string,
): CemeteryCeremonyPersistedState {
  return {
    schemaVersion: CEMETERY_CEREMONY_SCHEMA_VERSION,
    saveId: normalizeSaveId(saveId),
    memorialCount: 0,
    radiantMemorialCount: 0,
    ceremonyCount: 0,
    reincarnationCount: 0,
    totalEssenceExtracted: 0,
    deceasedQueue: [],
    memorials: [],
    lastRitualId: null,
    lastRitualDay: 0,
  };
}

function isValidRitualId(value: unknown): value is CeremonyRitualId {
  return (
    value === 'peaceful_lantern' ||
    value === 'grand_heroic' ||
    value === 'soul_reincarnation'
  );
}

function sanitizeDeceasedRecord(raw: unknown): DeceasedSoulRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<DeceasedSoulRecord>;
  if (typeof r.id !== 'string' || !r.id.trim()) return null;
  const cause =
    r.cause === 'combat' ||
    r.cause === 'seasonal_illness' ||
    r.cause === 'starvation' ||
    r.cause === 'old_age'
      ? r.cause
      : 'old_age';
  return {
    id: r.id.trim(),
    nameFa: typeof r.nameFa === 'string' && r.nameFa.trim() ? r.nameFa.trim() : 'نیاکان شهر',
    raceId: typeof r.raceId === 'string' && r.raceId.trim() ? r.raceId.trim() : 'human',
    ageYears: safeNonNegInt(r.ageYears, 80, 10_000),
    cause,
    causeFa: typeof r.causeFa === 'string' && r.causeFa.trim() ? r.causeFa.trim() : 'آرامش جاودان',
    inheritedSkillPct: Math.min(50, Math.max(0, safeFinite(r.inheritedSkillPct, 8))),
    gameDay: safeNonNegInt(r.gameDay, 1, 10_000_000),
  };
}

function sanitizeMemorialEntry(raw: unknown): MemorialEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Partial<MemorialEntry>;
  if (typeof m.id !== 'string' || !m.id.trim()) return null;
  const ritualId: CeremonyRitualId = isValidRitualId(m.ritualId)
    ? m.ritualId
    : 'peaceful_lantern';
  return {
    id: m.id.trim(),
    nameFa: typeof m.nameFa === 'string' && m.nameFa.trim() ? m.nameFa.trim() : 'یادمان نیاکان',
    ritualId,
    radiant: Boolean(m.radiant),
    gameDay: safeNonNegInt(m.gameDay, 1, 10_000_000),
    essenceExtracted: safeNonNegInt(m.essenceExtracted, 0, 10_000),
  };
}

export function sanitizeCemeteryCeremonyState(
  raw: unknown,
  saveId: string,
): CemeteryCeremonyPersistedState {
  const cleanSaveId = normalizeSaveId(saveId);
  if (!raw || typeof raw !== 'object') {
    return createDefaultCemeteryCeremonyState(cleanSaveId);
  }
  const obj = raw as Record<string, unknown>;
  const rawQueue = Array.isArray(obj.deceasedQueue) ? obj.deceasedQueue : [];
  const deceasedQueue: DeceasedSoulRecord[] = [];
  for (let i = 0; i < rawQueue.length && deceasedQueue.length < MAX_DECEASED_QUEUE; i += 1) {
    const clean = sanitizeDeceasedRecord(rawQueue[i]);
    if (clean && !deceasedQueue.some((item) => item.id === clean.id)) {
      deceasedQueue.push(clean);
    }
  }

  const rawMemorials = Array.isArray(obj.memorials) ? obj.memorials : [];
  const memorials: MemorialEntry[] = [];
  for (let i = 0; i < rawMemorials.length && memorials.length < MAX_MEMORIALS; i += 1) {
    const clean = sanitizeMemorialEntry(rawMemorials[i]);
    if (clean) memorials.push(clean);
  }

  return {
    schemaVersion: CEMETERY_CEREMONY_SCHEMA_VERSION,
    saveId: cleanSaveId,
    memorialCount: Math.max(memorials.length, safeNonNegInt(obj.memorialCount, 0, 100_000)),
    radiantMemorialCount: safeNonNegInt(obj.radiantMemorialCount, 0, 100_000),
    ceremonyCount: safeNonNegInt(obj.ceremonyCount, 0, 1_000_000),
    reincarnationCount: safeNonNegInt(obj.reincarnationCount, 0, 1_000_000),
    totalEssenceExtracted: safeNonNegInt(obj.totalEssenceExtracted, 0, 100_000_000),
    deceasedQueue,
    memorials,
    lastRitualId: isValidRitualId(obj.lastRitualId) ? obj.lastRitualId : null,
    lastRitualDay: safeNonNegInt(obj.lastRitualDay, 0, 10_000_000),
  };
}

function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadCemeteryCeremonyState(saveId: string): CemeteryCeremonyPersistedState {
  const cleanSaveId = normalizeSaveId(saveId);
  const storage = getLocalStorageSafe();
  if (!storage) {
    return createDefaultCemeteryCeremonyState(cleanSaveId);
  }
  try {
    const raw = storage.getItem(getCemeteryCeremonyStorageKey(cleanSaveId));
    if (!raw) return createDefaultCemeteryCeremonyState(cleanSaveId);
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeCemeteryCeremonyState(parsed, cleanSaveId);
  } catch {
    return createDefaultCemeteryCeremonyState(cleanSaveId);
  }
}

export function saveCemeteryCeremonyState(
  saveId: string,
  state: CemeteryCeremonyPersistedState,
): void {
  const cleanSaveId = normalizeSaveId(saveId);
  const storage = getLocalStorageSafe();
  if (!storage) return;
  try {
    const clean = sanitizeCemeteryCeremonyState(state, cleanSaveId);
    storage.setItem(getCemeteryCeremonyStorageKey(cleanSaveId), JSON.stringify(clean));
  } catch {
    // Ignore quota or restricted storage errors to remain 100% offline-resilient.
  }
}

export function clearCemeteryCeremonyState(saveId: string): void {
  const trimmed = typeof saveId === 'string' ? saveId.trim() : '';
  if (!trimmed) return;
  const storage = getLocalStorageSafe();
  if (!storage) return;
  try {
    storage.removeItem(`${CEMETERY_CEREMONY_STORAGE_PREFIX}${trimmed}`);
  } catch {
    // Ignore storage cleanup errors.
  }
}

/**
 * Enqueues a deceased soul for an upcoming burial ceremony without mutating input state.
 */
export function enqueueDeceasedSoulForCeremony(
  state: CemeteryCeremonyPersistedState,
  record: DeceasedSoulRecord,
): CemeteryCeremonyPersistedState {
  const clean = sanitizeDeceasedRecord(record);
  if (!clean) return state;
  if (state.deceasedQueue.some((item) => item.id === clean.id)) {
    return state;
  }
  const nextQueue = [clean, ...state.deceasedQueue].slice(0, MAX_DECEASED_QUEUE);
  return {
    ...state,
    deceasedQueue: nextQueue,
  };
}

function hasActionKey(
  processed: ReadonlySet<string> | readonly string[] | undefined,
  actionKey: string | undefined,
): boolean {
  if (!actionKey || !processed) return false;
  if (processed instanceof Set) return processed.has(actionKey);
  return Array.isArray(processed) && processed.includes(actionKey);
}

/**
 * Executes one of the 3 cemetery ceremonies atomically with:
 * - No double deduction when `actionKey` is already processed.
 * - Soft-lock floor on `peaceful_lantern` so players with 0 gold and 0 deceased souls
 *   can ALWAYS hold an ancestral memorial ritual and earn Soul Essence.
 * - Full `Number.isFinite` safety against `NaN` / `Infinity` / negative inputs.
 */
export function executeCemeteryCeremony(
  input: CeremonyExecutionInput,
): CeremonyExecutionResult {
  const safeState = sanitizeCemeteryCeremonyState(input.state, input.state?.saveId ?? 'default');
  const safeGold = safeNonNegInt(input.currentGold, 0);
  const safeEssence = safeNonNegInt(input.currentSoulEssence, 0);
  const safeDay = Math.max(1, safeNonNegInt(input.currentGameDay, 1, 10_000_000));

  if (!isValidRitualId(input.ritualId)) {
    return {
      ok: false,
      alreadyProcessed: false,
      usedSoftLockFloor: false,
      reasonCode: 'invalid_ritual',
      ritualId: 'peaceful_lantern',
      nextState: safeState,
      nextGold: safeGold,
      goldSpent: 0,
      nextSoulEssence: safeEssence,
      essenceSpent: 0,
      essenceGained: 0,
      moraleBoostPct: 0,
      populationBonus: 0,
      heroPowerBonus: 0,
      honoredSoulNameFa: 'نیاکان شهر',
      messageFa: 'آیین انتخاب‌شده معتبر نیست.',
    };
  }

  const spec = CEREMONY_RITUAL_SPECS[input.ritualId];

  if (hasActionKey(input.processedActionKeys, input.actionKey)) {
    return {
      ok: false,
      alreadyProcessed: true,
      usedSoftLockFloor: false,
      reasonCode: 'duplicate_action',
      ritualId: spec.id,
      nextState: safeState,
      nextGold: safeGold,
      goldSpent: 0,
      nextSoulEssence: safeEssence,
      essenceSpent: 0,
      essenceGained: 0,
      moraleBoostPct: 0,
      populationBonus: 0,
      heroPowerBonus: 0,
      honoredSoulNameFa: 'نیاکان شهر',
      messageFa: 'این آیین پیش‌تر ثبت شده است.',
    };
  }

  // Pick honored soul from deceased queue (or fallback ancestral memorial)
  const queueIndex = input.targetSoulId
    ? safeState.deceasedQueue.findIndex((s) => s.id === input.targetSoulId)
    : safeState.deceasedQueue.length > 0
      ? 0
      : -1;
  const honoredRecord = queueIndex >= 0 ? safeState.deceasedQueue[queueIndex] : null;
  const honoredNameFa = honoredRecord ? honoredRecord.nameFa : 'نیاکان کهن شهر';

  if (spec.id === 'grand_heroic') {
    if (safeGold < spec.goldCost) {
      return {
        ok: false,
        alreadyProcessed: false,
        usedSoftLockFloor: false,
        reasonCode: 'insufficient_gold',
        ritualId: spec.id,
        nextState: safeState,
        nextGold: safeGold,
        goldSpent: 0,
        nextSoulEssence: safeEssence,
        essenceSpent: 0,
        essenceGained: 0,
        moraleBoostPct: 0,
        populationBonus: 0,
        heroPowerBonus: 0,
        honoredSoulNameFa: honoredNameFa,
        messageFa: `برای آیین باشکوه پهلوانی ${spec.goldCost.toLocaleString('fa-IR')} طلا نیاز است.`,
      };
    }
  }

  if (spec.id === 'soul_reincarnation') {
    if (safeEssence < spec.essenceCost) {
      return {
        ok: false,
        alreadyProcessed: false,
        usedSoftLockFloor: false,
        reasonCode: 'insufficient_essence',
        ritualId: spec.id,
        nextState: safeState,
        nextGold: safeGold,
        goldSpent: 0,
        nextSoulEssence: safeEssence,
        essenceSpent: 0,
        essenceGained: 0,
        moraleBoostPct: 0,
        populationBonus: 0,
        heroPowerBonus: 0,
        honoredSoulNameFa: honoredNameFa,
        messageFa: `برای آیین عروج و تناسخ ${spec.essenceCost.toLocaleString('fa-IR')} جوهر روح نیاز است.`,
      };
    }
  }

  const nextGold = Math.max(0, safeGold - spec.goldCost);
  const goldSpent = safeGold - nextGold;
  const nextQueue =
    spec.id !== 'soul_reincarnation' && queueIndex >= 0
      ? safeState.deceasedQueue.filter((_, idx) => idx !== queueIndex)
      : safeState.deceasedQueue;

  if (spec.id === 'soul_reincarnation') {
    const nextEssence = Math.max(0, safeEssence - spec.essenceCost);
    const essenceSpent = safeEssence - nextEssence;
    const nextState: CemeteryCeremonyPersistedState = {
      ...safeState,
      reincarnationCount: safeState.reincarnationCount + 1,
      ceremonyCount: safeState.ceremonyCount + 1,
      lastRitualId: spec.id,
      lastRitualDay: safeDay,
    };
    return {
      ok: true,
      alreadyProcessed: false,
      usedSoftLockFloor: false,
      reasonCode: 'ok',
      ritualId: spec.id,
      nextState,
      nextGold,
      goldSpent: 0,
      nextSoulEssence: nextEssence,
      essenceSpent,
      essenceGained: 0,
      moraleBoostPct: spec.moraleBoostPct,
      populationBonus: spec.populationBonus,
      heroPowerBonus: spec.heroPowerBonus,
      honoredSoulNameFa: honoredNameFa,
      messageFa: `روح «${honoredNameFa}» تناسخ یافت: +${spec.populationBonus.toLocaleString('fa-IR')} نسل تازه، +${spec.heroPowerBonus.toLocaleString('fa-IR')} قدرت قهرمان و +${spec.moraleBoostPct.toLocaleString('fa-IR')}٪ روحیه.`,
    };
  }

  // Burial / Ancestral memorial ceremonies (peaceful_lantern or grand_heroic)
  const skillBonus = honoredRecord
    ? Math.min(8, Math.round(safeFinite(honoredRecord.inheritedSkillPct, 0) * 0.35))
    : 0;
  const usedSoftLockFloor =
    spec.id === 'peaceful_lantern' && safeGold === 0 && !honoredRecord;
  const computedEssence = usedSoftLockFloor
    ? Math.max(SOFT_LOCK_FLOOR_ESSENCE_GRANT, spec.baseEssenceReward)
    : Math.max(
        spec.id === 'grand_heroic'
          ? SOFT_LOCK_FLOOR_ESSENCE_GRANT * GRAND_HEROIC_ESSENCE_MULTIPLIER
          : SOFT_LOCK_FLOOR_ESSENCE_GRANT,
        spec.baseEssenceReward + skillBonus * (spec.id === 'grand_heroic' ? GRAND_HEROIC_ESSENCE_MULTIPLIER : 1),
      );

  const memorialEntry: MemorialEntry = {
    id: `mem-${safeState.saveId}-${safeState.ceremonyCount + 1}-${safeDay}`,
    nameFa: honoredNameFa,
    ritualId: spec.id,
    radiant: spec.isRadiantMemorial,
    gameDay: safeDay,
    essenceExtracted: computedEssence,
  };

  const nextState: CemeteryCeremonyPersistedState = {
    ...safeState,
    memorialCount: safeState.memorialCount + 1,
    radiantMemorialCount:
      safeState.radiantMemorialCount + (spec.isRadiantMemorial ? 1 : 0),
    ceremonyCount: safeState.ceremonyCount + 1,
    totalEssenceExtracted: safeState.totalEssenceExtracted + computedEssence,
    deceasedQueue: nextQueue,
    memorials: [memorialEntry, ...safeState.memorials].slice(0, MAX_MEMORIALS),
    lastRitualId: spec.id,
    lastRitualDay: safeDay,
  };

  const messageFa =
    spec.id === 'grand_heroic'
      ? `آیین باشکوه پهلوانی برای «${honoredNameFa}» برگزار شد: +${computedEssence.toLocaleString('fa-IR')} جوهر روح و +${spec.moraleBoostPct.toLocaleString('fa-IR')}٪ روحیه.`
      : `آیین یادبود و تدفین «${honoredNameFa}» برگزار شد: +${computedEssence.toLocaleString('fa-IR')} جوهر روح و +${spec.moraleBoostPct.toLocaleString('fa-IR')}٪ روحیه.`;

  return {
    ok: true,
    alreadyProcessed: false,
    usedSoftLockFloor,
    reasonCode: 'ok',
    ritualId: spec.id,
    nextState,
    nextGold,
    goldSpent,
    nextSoulEssence: safeEssence + computedEssence,
    essenceSpent: 0,
    essenceGained: computedEssence,
    moraleBoostPct: spec.moraleBoostPct,
    populationBonus: 0,
    heroPowerBonus: spec.heroPowerBonus,
    honoredSoulNameFa: honoredNameFa,
    messageFa,
  };
}

/** Creates a pre-allocated timeline state struct (zero allocations during stepping). */
export function createCeremonyTimelineState(): CeremonyTimelineState {
  return {
    phase: 'idle',
    ritualId: 'peaceful_lantern',
    elapsedSec: 0,
    phaseDurationSec: 0,
    phaseProgress: 0,
    overallProgress: 0,
    justEnteredBurial: false,
    justEnteredAscension: false,
    justCompleted: false,
    reducedMotion: false,
  };
}

/** Starts a ceremony timeline in-place (zero allocations). */
export function startCeremonyTimelineInPlace(
  timeline: CeremonyTimelineState,
  ritualId: CeremonyRitualId,
  reducedMotion = false,
  durations: CeremonyPhaseDurations = DEFAULT_CEREMONY_DURATIONS,
): CeremonyTimelineState {
  const validRitual: CeremonyRitualId = isValidRitualId(ritualId)
    ? ritualId
    : 'peaceful_lantern';
  const motionScale = reducedMotion ? 0.35 : 1;
  const processionSec = Math.max(0.25, safeFinite(durations.processionSec, 3.4) * motionScale);
  const burialSec = Math.max(0.25, safeFinite(durations.burialSec, 2.2) * motionScale);
  const ascensionSec = Math.max(0.25, safeFinite(durations.ascensionSec, 2.6) * motionScale);

  timeline.ritualId = validRitual;
  timeline.reducedMotion = Boolean(reducedMotion);
  timeline.elapsedSec = 0;
  timeline.phaseProgress = 0;
  timeline.overallProgress = 0;
  timeline.justEnteredBurial = false;
  timeline.justEnteredAscension = false;
  timeline.justCompleted = false;

  if (validRitual === 'soul_reincarnation') {
    timeline.phase = 'ascension';
    timeline.phaseDurationSec = ascensionSec;
    timeline.overallProgress = 0.65;
    timeline.justEnteredAscension = true;
  } else {
    timeline.phase = 'procession';
    timeline.phaseDurationSec = processionSec;
    // Retain non-unused sanity check
    void burialSec;
  }
  return timeline;
}

/** Resets timeline back to idle in-place. */
export function resetCeremonyTimelineInPlace(
  timeline: CeremonyTimelineState,
): CeremonyTimelineState {
  timeline.phase = 'idle';
  timeline.elapsedSec = 0;
  timeline.phaseDurationSec = 0;
  timeline.phaseProgress = 0;
  timeline.overallProgress = 0;
  timeline.justEnteredBurial = false;
  timeline.justEnteredAscension = false;
  timeline.justCompleted = false;
  return timeline;
}

/**
 * Advances the ceremony timeline state machine strictly in-place (ZERO heap allocations):
 * `idle` -> `procession` -> `burial` -> `ascension` -> `completed`
 */
export function advanceCeremonyTimelineInPlace(
  timeline: CeremonyTimelineState,
  deltaSec: number,
  durations: CeremonyPhaseDurations = DEFAULT_CEREMONY_DURATIONS,
): CeremonyTimelineState {
  timeline.justEnteredBurial = false;
  timeline.justEnteredAscension = false;
  timeline.justCompleted = false;

  if (timeline.phase === 'idle' || timeline.phase === 'completed') {
    return timeline;
  }

  const dt = Number.isFinite(deltaSec) && deltaSec > 0 ? Math.min(deltaSec, 0.25) : 0;
  const motionScale = timeline.reducedMotion ? 0.35 : 1;
  const pDur = Math.max(0.25, safeFinite(durations.processionSec, 3.4) * motionScale);
  const bDur = Math.max(0.25, safeFinite(durations.burialSec, 2.2) * motionScale);
  const aDur = Math.max(0.25, safeFinite(durations.ascensionSec, 2.6) * motionScale);
  const totalDur = pDur + bDur + aDur;

  timeline.elapsedSec += dt;

  let safetyLoops = 0;
  while (safetyLoops < 4) {
    safetyLoops += 1;
    const currentDur = Math.max(0.25, timeline.phaseDurationSec);
    if (timeline.elapsedSec < currentDur) {
      timeline.phaseProgress = clamp01(timeline.elapsedSec / currentDur);
      break;
    }

    timeline.elapsedSec -= currentDur;
    if (timeline.phase === 'procession') {
      timeline.phase = 'burial';
      timeline.phaseDurationSec = bDur;
      timeline.phaseProgress = 0;
      timeline.justEnteredBurial = true;
    } else if (timeline.phase === 'burial') {
      timeline.phase = 'ascension';
      timeline.phaseDurationSec = aDur;
      timeline.phaseProgress = 0;
      timeline.justEnteredAscension = true;
    } else if (timeline.phase === 'ascension') {
      timeline.phase = 'completed';
      timeline.phaseDurationSec = 0;
      timeline.elapsedSec = 0;
      timeline.phaseProgress = 1;
      timeline.overallProgress = 1;
      timeline.justCompleted = true;
      return timeline;
    } else {
      break;
    }
  }

  if (timeline.phase === 'procession') {
    timeline.overallProgress = clamp01(timeline.elapsedSec / totalDur);
  } else if (timeline.phase === 'burial') {
    timeline.overallProgress = clamp01((pDur + timeline.elapsedSec) / totalDur);
  } else if (timeline.phase === 'ascension') {
    timeline.overallProgress = clamp01((pDur + bDur + timeline.elapsedSec) / totalDur);
  } else if (timeline.phase === 'completed') {
    timeline.overallProgress = 1;
  }

  return timeline;
}

/**
 * Pure palette helper so CityCemetery3D switches cleanly between twilight marble
 * and Iran-Shahr turquoise-gold Persian memorial garden aesthetics.
 */
export interface CemeteryThemePalette {
  readonly skyHex: string;
  readonly fogHex: string;
  readonly stoneBaseHex: string;
  readonly stoneTrimHex: string;
  readonly archHex: string;
  readonly poolWaterHex: string;
  readonly poolEmissiveHex: string;
  readonly accentPrimaryHex: string;
  readonly accentGoldHex: string;
  readonly cypressLowerHex: string;
  readonly cypressTopHex: string;
  readonly pathwayHex: string;
}

export function resolveCemeteryThemePalette(
  isIranShahrActive: boolean,
): CemeteryThemePalette {
  if (isIranShahrActive) {
    return {
      skyHex: '#0b1826',
      fogHex: '#0b1826',
      stoneBaseHex: '#2f2a22',
      stoneTrimHex: '#c8a96e',
      archHex: '#0d7f89',
      poolWaterHex: '#14b8a6',
      poolEmissiveHex: '#0d9488',
      accentPrimaryHex: '#2dd4bf',
      accentGoldHex: '#f5b942',
      cypressLowerHex: '#113c34',
      cypressTopHex: '#1b5a4d',
      pathwayHex: '#514332',
    };
  }
  return {
    skyHex: '#070b16',
    fogHex: '#070b16',
    stoneBaseHex: '#161e2e',
    stoneTrimHex: '#334155',
    archHex: '#1e293b',
    poolWaterHex: '#0284c7',
    poolEmissiveHex: '#0369a1',
    accentPrimaryHex: '#38bdf8',
    accentGoldHex: '#fbbf24',
    cypressLowerHex: '#0f292a',
    cypressTopHex: '#163e40',
    pathwayHex: '#253147',
  };
}
