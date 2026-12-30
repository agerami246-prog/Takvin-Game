/**
 * TakvinGenesisAI (v1.2) — Offline Emergent Storyteller & Faction Narrative Memory Engine
 *
 * Pure, deterministic, 100% offline drama pacing director and fixed-capacity faction
 * memory ring buffer for «تکوین: معمار سیارات».
 *
 * Engineering Guarantees:
 * - Zero external dependencies, zero eval, zero DOM/WebGL/window/localStorage access.
 * - Zero allocations in hot tick loops: all state, ring buffer slots, decay tracking,
 *   and summary outputs use pre-allocated typed arrays and in-place mutation.
 * - Strict Lv.1 Calm Rule: hard-locked in `calm_foundation` at `mainHouseLevel <= 1`.
 * - Respects `maxCrisesIn24h <= 4` and soft-lock floor (`economyHealth < 0.25`).
 * - Mandatory `recovery_boon` cooldown window immediately after every `dramatic_peak`.
 * - Every numeric input guarded by `Number.isFinite` / `clampFinite`.
 * - 100% pure natural Persian (`fa-IR`) player-facing strings (zero ASCII/English tokens).
 */

import { clampFinite } from './prngAndSecurity';
import {
  DIRECTOR_UTILITY_EVENT_CODES,
  PLAYER_MEMORY_EVENT_CODES,
  type DirectorUtilityEventCode,
  type PlayerMemoryEventCode,
} from '../coreGameplayDirectorTypes';

export const EMERGENT_STORYTELLER_VERSION = '1.2' as const;
export const FACTION_NARRATIVE_MEMORY_CAPACITY = 16 as const;
export const STORYTELLER_MAX_CRISES_24H = 4 as const;
export const STORYTELLER_SOFT_LOCK_ECONOMY_FLOOR = 0.25 as const;
export const STORYTELLER_DEFAULT_RECOVERY_SEC = 18 as const;
export const STORYTELLER_MAX_DT_SEC = 30 as const;
export const STORYTELLER_MEMORY_DECAY_PER_TICK = 0.015 as const;
export const STORYTELLER_PEAK_MAX_SEC = 12 as const;
export const STORYTELLER_TENSION_ALPHA = 0.18 as const;
export const STORYTELLER_MIN_RELIEF_TICKS = 8 as const;
export const STORYTELLER_MAX_LOW_TENSION_TICKS = 10 as const;
export const STORYTELLER_RECENT_EVENT_HISTORY = 4 as const;
export const PLAYER_NARRATIVE_MEMORY_CAPACITY = 16 as const;

export type StorytellerPacingPhase =
  | 'calm_foundation'
  | 'rising_tension'
  | 'dramatic_peak'
  | 'recovery_boon';

export const STORYTELLER_PACING_PHASES: readonly StorytellerPacingPhase[] = Object.freeze([
  'calm_foundation',
  'rising_tension',
  'dramatic_peak',
  'recovery_boon',
]);

export type FactionNarrativeMemoryKind =
  | 'treaty_signed'
  | 'trade_boom'
  | 'border_skirmish'
  | 'crisis_survived'
  | 'betrayal_grudge'
  | 'heroic_victory';

export const FACTION_NARRATIVE_MEMORY_KINDS: readonly FactionNarrativeMemoryKind[] = Object.freeze([
  'treaty_signed',
  'trade_boom',
  'border_skirmish',
  'crisis_survived',
  'betrayal_grudge',
  'heroic_victory',
]);

const KIND_TO_CODE: Readonly<Record<FactionNarrativeMemoryKind, number>> = Object.freeze({
  treaty_signed: 1,
  trade_boom: 2,
  border_skirmish: 3,
  crisis_survived: 4,
  betrayal_grudge: 5,
  heroic_victory: 6,
});

const CODE_TO_KIND: readonly (FactionNarrativeMemoryKind | null)[] = Object.freeze([
  null,
  'treaty_signed',
  'trade_boom',
  'border_skirmish',
  'crisis_survived',
  'betrayal_grudge',
  'heroic_victory',
]);

// Trust/grudge base weights per memory code (index 0 = empty slot)
const KIND_TRUST_WEIGHT = new Float32Array([0, 0.42, 0.28, 0, 0.32, 0, 0.38]);
const KIND_GRUDGE_WEIGHT = new Float32Array([0, 0, 0, 0.36, 0, 0.58, 0]);

// ---------------------------------------------------------------------------
// Pre-allocated Frozen Persian Text Lookups (Zero runtime string allocation)
// ---------------------------------------------------------------------------

export const STORYTELLER_PHASE_LABELS_FA: Readonly<Record<StorytellerPacingPhase, string>> =
  Object.freeze({
    calm_foundation: 'آرامش و شکوفایی',
    rising_tension: 'تنش فزاینده',
    dramatic_peak: 'اوج تنش دیپلماتیک',
    recovery_boon: 'تنفس و بازسازی',
  });

export const STORYTELLER_PHASE_LINES_FA: Readonly<Record<StorytellerPacingPhase, string>> =
  Object.freeze({
    calm_foundation: 'آهنگ جهان آرام و مساعد ساخت‌وساز، تجارت و رشد جمعیت است.',
    rising_tension: 'فشار اقلیمی و رقابت مرزی رو به افزایش است؛ آمادگی پیشگیرانه پیشنهاد می‌شود.',
    dramatic_peak: 'اوج تنش دیپلماتیک برقرار است؛ حفظ ذخایر حیاتی و تاب‌آوری شهر اولویت دارد.',
    recovery_boon:
      'دوره تنفس و فرصت طلایی بازسازی پس از بحران برقرار است؛ اکنون زمان تقویت روحیه و خزانه است.',
  });

export const FACTION_MEMORY_LINES_FA: Readonly<Record<FactionNarrativeMemoryKind, string>> =
  Object.freeze({
    treaty_signed: 'امضای پیمان هم‌پیمانی اعتماد جناح‌ها را تقویت کرده است.',
    trade_boom: 'رونق کاروان‌های تجاری پیوند اقتصادی همسایگان را گرم‌تر کرده است.',
    border_skirmish: 'اصطکاک مرزی گذشته هنوز بر احتیاط دیپلماتیک سایه انداخته است.',
    crisis_survived: 'همیاری در عبور از بحران گذشته اعتماد و همبستگی را بالا برده است.',
    betrayal_grudge: 'رنجش پیمان‌شکنی پیشین نیازمند دلجویی و هوشیاری دیپلماتیک است.',
    heroic_victory: 'پیروزی مشترک اخیر احترام و همگرایی جناح‌ها را افزوده است.',
  });

const FACTION_MEMORY_LINES_BY_CODE: readonly string[] = Object.freeze([
  '',
  FACTION_MEMORY_LINES_FA.treaty_signed,
  FACTION_MEMORY_LINES_FA.trade_boom,
  FACTION_MEMORY_LINES_FA.border_skirmish,
  FACTION_MEMORY_LINES_FA.crisis_survived,
  FACTION_MEMORY_LINES_FA.betrayal_grudge,
  FACTION_MEMORY_LINES_FA.heroic_victory,
]);

// Combined pre-allocated pure-Persian summary lines indexed by phase × memoryCode
// so `resolveStorytellerInsightFa` never allocates/concatenates at runtime either.
const PHASE_INDEX: Readonly<Record<StorytellerPacingPhase, number>> = Object.freeze({
  calm_foundation: 0,
  rising_tension: 1,
  dramatic_peak: 2,
  recovery_boon: 3,
});

const COMBINED_INSIGHT_TABLE_FA: readonly string[] = (() => {
  const table: string[] = [];
  for (let p = 0; p < STORYTELLER_PACING_PHASES.length; p += 1) {
    const phase = STORYTELLER_PACING_PHASES[p];
    const pLine = STORYTELLER_PHASE_LINES_FA[phase];
    for (let k = 0; k < FACTION_MEMORY_LINES_BY_CODE.length; k += 1) {
      const mLine = FACTION_MEMORY_LINES_BY_CODE[k];
      table.push(mLine.length > 0 ? `${pLine} ${mLine}` : pLine);
    }
  }
  return Object.freeze(table);
})();

const COMBINED_INSIGHT_STRIDE = FACTION_MEMORY_LINES_BY_CODE.length; // 7

// ---------------------------------------------------------------------------
// Data Contracts & Fixed-Capacity Ring Buffer
// ---------------------------------------------------------------------------

export interface FactionNarrativeMemoryInput {
  readonly kind: FactionNarrativeMemoryKind;
  readonly factionId: string;
  readonly intensity?: number | null;
  readonly tick?: number | null;
  // Optional unified Sawtooth Tension Director inputs
  readonly cityHealth?: number | null;
  readonly resourceRatio?: number | null;
  readonly ecosystemDanger?: number | null;
  readonly recentDefeatWeight?: number | null;
  readonly combatIntensity?: number | null;
  readonly dungeonPressure?: number | null;
  readonly mainStoryBeatActive?: boolean | null;
}

export interface FactionNarrativeMemoryPool {
  readonly capacity: number;
  readonly kindCodes: Uint8Array;
  readonly factionIds: string[];
  readonly intensities: Float32Array;
  readonly ticks: Float64Array;
  readonly decayedWeights: Float32Array;
  writeCursor: number;
  count: number;
  lastWrittenIndex: number;
  totalRecorded: number;
}

export interface StorytellerRuntimeBuffer {
  readonly version: typeof EMERGENT_STORYTELLER_VERSION;
  pacingPhase: StorytellerPacingPhase;
  tensionScore: number;
  crisisThrottleMultiplier: number;
  boonOpportunityWeight: number;
  recoveryRemainingSec: number;
  phaseElapsedSec: number;
  currentTick: number;
  lastMainHouseLevel: number;
  peaksSurvivedCount: number;
  totalSteps: number;
  dominantTrustBias: number;
  dominantGrudgeBias: number;
  lv1Locked: boolean;
  readonly memoryPool: FactionNarrativeMemoryPool;
  // Unified Sawtooth Tension & Utility Director state (Zero-Allocation SoA)
  tensionIndex: number;
  lowTensionStreak: number;
  ticksSinceLastCrisis: number;
  linkedMemoryTargetId: number;
  lastUtilityEventCode: DirectorUtilityEventCode;
  readonly recentEventIds: Int32Array;
  recentEventWriteCursor: number;
  readonly playerMemoryCodes: Uint8Array;
  readonly playerMemoryTargetIds: Int32Array;
  readonly playerMemoryTicks: Float64Array;
  playerMemoryCursor: number;
  playerMemoryCount: number;
}

export interface StorytellerStepInput {
  readonly mainHouseLevel?: number | null;
  readonly economyHealth?: number | null;
  readonly security?: number | null;
  readonly happiness?: number | null;
  readonly warCount?: number | null;
  readonly alliedCount?: number | null;
  readonly tradeCount?: number | null;
  readonly climateStress?: number | null;
  readonly nesyanPresence?: number | null;
  readonly crisesInLast24h?: number | null;
  readonly activeCrisis?: boolean | null;
  readonly tick?: number | null;
  // Optional unified Sawtooth Tension Director inputs
  readonly cityHealth?: number | null;
  readonly resourceRatio?: number | null;
  readonly ecosystemDanger?: number | null;
  readonly recentDefeatWeight?: number | null;
  readonly combatIntensity?: number | null;
  readonly dungeonPressure?: number | null;
  readonly mainStoryBeatActive?: boolean | null;
}

export interface FactionNarrativeBiasOut {
  factionId: string;
  trustBias: number;
  grudgeBias: number;
  netDisposition: number;
  memoryCount: number;
  lastEventKind: FactionNarrativeMemoryKind | null;
  lastEventLineFa: string;
}

export interface StorytellerPulseSummaryOut {
  pacingPhase: StorytellerPacingPhase;
  phaseLabelFa: string;
  tensionScore: number;
  crisisThrottleMultiplier: number;
  boonOpportunityWeight: number;
  recoveryRemainingSec: number;
  lv1Locked: boolean;
  memoryCount: number;
  dominantTrustBias: number;
  dominantGrudgeBias: number;
  lastMemoryKind: FactionNarrativeMemoryKind | null;
  lastMemoryFactionId: string;
  phaseLineFa: string;
  lastMemoryLineFa: string;
  headlineFa: string;
}

// ---------------------------------------------------------------------------
// Pre-allocation Factories
// ---------------------------------------------------------------------------

function createEmptyMemoryPool(): FactionNarrativeMemoryPool {
  const factionIds = new Array<string>(FACTION_NARRATIVE_MEMORY_CAPACITY);
  for (let i = 0; i < FACTION_NARRATIVE_MEMORY_CAPACITY; i += 1) {
    factionIds[i] = '';
  }
  return {
    capacity: FACTION_NARRATIVE_MEMORY_CAPACITY,
    kindCodes: new Uint8Array(FACTION_NARRATIVE_MEMORY_CAPACITY),
    factionIds,
    intensities: new Float32Array(FACTION_NARRATIVE_MEMORY_CAPACITY),
    ticks: new Float64Array(FACTION_NARRATIVE_MEMORY_CAPACITY),
    decayedWeights: new Float32Array(FACTION_NARRATIVE_MEMORY_CAPACITY),
    writeCursor: 0,
    count: 0,
    lastWrittenIndex: -1,
    totalRecorded: 0,
  };
}

/**
 * Allocates the complete reusable storyteller & faction memory runtime buffer once.
 * Zero subsequent heap growth or allocation occurs during ticks or memory recording.
 */
export function createStorytellerRuntimeBuffer(): StorytellerRuntimeBuffer {
  return {
    version: EMERGENT_STORYTELLER_VERSION,
    pacingPhase: 'calm_foundation',
    tensionScore: 10,
    crisisThrottleMultiplier: 0,
    boonOpportunityWeight: 0.65,
    recoveryRemainingSec: 0,
    phaseElapsedSec: 0,
    currentTick: 0,
    lastMainHouseLevel: 1,
    peaksSurvivedCount: 0,
    totalSteps: 0,
    dominantTrustBias: 0,
    dominantGrudgeBias: 0,
    lv1Locked: true,
    memoryPool: createEmptyMemoryPool(),
    tensionIndex: 0.1,
    lowTensionStreak: 0,
    ticksSinceLastCrisis: STORYTELLER_MIN_RELIEF_TICKS,
    linkedMemoryTargetId: 0,
    lastUtilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.NO_OP,
    recentEventIds: new Int32Array(STORYTELLER_RECENT_EVENT_HISTORY),
    recentEventWriteCursor: 0,
    playerMemoryCodes: new Uint8Array(PLAYER_NARRATIVE_MEMORY_CAPACITY),
    playerMemoryTargetIds: new Int32Array(PLAYER_NARRATIVE_MEMORY_CAPACITY),
    playerMemoryTicks: new Float64Array(PLAYER_NARRATIVE_MEMORY_CAPACITY),
    playerMemoryCursor: 0,
    playerMemoryCount: 0,
  };
}

export function createFactionNarrativeBiasOut(): FactionNarrativeBiasOut {
  return {
    factionId: '',
    trustBias: 0,
    grudgeBias: 0,
    netDisposition: 0,
    memoryCount: 0,
    lastEventKind: null,
    lastEventLineFa: '',
  };
}

export function createStorytellerPulseSummaryOut(): StorytellerPulseSummaryOut {
  return {
    pacingPhase: 'calm_foundation',
    phaseLabelFa: STORYTELLER_PHASE_LABELS_FA.calm_foundation,
    tensionScore: 10,
    crisisThrottleMultiplier: 0,
    boonOpportunityWeight: 0.65,
    recoveryRemainingSec: 0,
    lv1Locked: true,
    memoryCount: 0,
    dominantTrustBias: 0,
    dominantGrudgeBias: 0,
    lastMemoryKind: null,
    lastMemoryFactionId: '',
    phaseLineFa: STORYTELLER_PHASE_LINES_FA.calm_foundation,
    lastMemoryLineFa: '',
    headlineFa: STORYTELLER_PHASE_LINES_FA.calm_foundation,
  };
}

// ---------------------------------------------------------------------------
// Faction Narrative Memory Ring Buffer Operations (Zero-Allocation)
// ---------------------------------------------------------------------------

function resolveKindCode(raw: string | null | undefined): number {
  if (!raw) return 0;
  return Object.prototype.hasOwnProperty.call(KIND_TO_CODE, raw)
    ? KIND_TO_CODE[raw as FactionNarrativeMemoryKind]
    : 0;
}

function sanitizeFactionId(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 64) : '';
}

function computeDecayFactor(eventTick: number, currentTick: number): number {
  const safeEvent = Number.isFinite(eventTick) && eventTick >= 0 ? eventTick : 0;
  const safeCurrent = Number.isFinite(currentTick) && currentTick >= 0 ? currentTick : safeEvent;
  const age = safeCurrent > safeEvent ? safeCurrent - safeEvent : 0;
  const decay = Math.exp(-age * STORYTELLER_MEMORY_DECAY_PER_TICK);
  return Number.isFinite(decay) ? decay : 0;
}

/**
 * Updates decayed weights and aggregate trust/grudge biases across all ring buffer slots in-place.
 */
function refreshMemoryDecayInPlace(buffer: StorytellerRuntimeBuffer): void {
  const pool = buffer.memoryPool;
  const currentTick = buffer.currentTick;
  const count = pool.count;
  let trustSum = 0;
  let grudgeSum = 0;

  for (let i = 0; i < count; i += 1) {
    const code = pool.kindCodes[i];
    if (code === 0) {
      pool.decayedWeights[i] = 0;
      continue;
    }
    const intensity = clampFinite(pool.intensities[i], 0, 1, 0.5);
    const weight = intensity * computeDecayFactor(pool.ticks[i], currentTick);
    pool.decayedWeights[i] = weight;
    trustSum += weight * KIND_TRUST_WEIGHT[code];
    grudgeSum += weight * KIND_GRUDGE_WEIGHT[code];
  }

  buffer.dominantTrustBias = clampFinite(trustSum, 0, 1, 0);
  buffer.dominantGrudgeBias = clampFinite(grudgeSum, 0, 1, 0);
}

/**
 * Records a key faction interaction into the fixed-capacity (16-slot) ring buffer in-place.
 * Never grows heap memory beyond `FACTION_NARRATIVE_MEMORY_CAPACITY`.
 */
export function recordFactionNarrativeMemoryInPlace(
  buffer: StorytellerRuntimeBuffer,
  entry: FactionNarrativeMemoryInput | null | undefined,
): StorytellerRuntimeBuffer {
  if (!entry) return buffer;
  const code = resolveKindCode(entry.kind);
  if (code === 0) return buffer;

  const factionId = sanitizeFactionId(entry.factionId);
  if (factionId.length === 0) return buffer;

  const pool = buffer.memoryPool;
  const idx = pool.writeCursor;
  const intensity = clampFinite(entry.intensity, 0.05, 1, 0.6);
  const rawTick = entry.tick;
  const tick =
    typeof rawTick === 'number' && Number.isFinite(rawTick) && rawTick >= 0
      ? Math.floor(rawTick)
      : buffer.currentTick;

  if (tick > buffer.currentTick) {
    buffer.currentTick = tick;
  }

  pool.kindCodes[idx] = code;
  pool.factionIds[idx] = factionId;
  pool.intensities[idx] = intensity;
  pool.ticks[idx] = tick;
  pool.decayedWeights[idx] = intensity * computeDecayFactor(tick, buffer.currentTick);

  pool.lastWrittenIndex = idx;
  pool.writeCursor = (idx + 1) % FACTION_NARRATIVE_MEMORY_CAPACITY;
  if (pool.count < FACTION_NARRATIVE_MEMORY_CAPACITY) {
    pool.count += 1;
  }
  pool.totalRecorded += 1;

  refreshMemoryDecayInPlace(buffer);
  return buffer;
}

/**
 * Computes decayed `trustBias`, `grudgeBias`, and latest Persian memory line for a specific
 * faction directly into `out` (strictly Zero-Allocation).
 */
export function computeFactionNarrativeBiasInto(
  buffer: StorytellerRuntimeBuffer,
  factionId: string | null | undefined,
  currentTick: number | null | undefined,
  out: FactionNarrativeBiasOut,
): FactionNarrativeBiasOut {
  const safeFaction = sanitizeFactionId(factionId);
  const evalTick =
    typeof currentTick === 'number' && Number.isFinite(currentTick) && currentTick >= 0
      ? Math.floor(currentTick)
      : buffer.currentTick;

  out.factionId = safeFaction;
  out.trustBias = 0;
  out.grudgeBias = 0;
  out.netDisposition = 0;
  out.memoryCount = 0;
  out.lastEventKind = null;
  out.lastEventLineFa = '';

  if (safeFaction.length === 0) return out;

  const pool = buffer.memoryPool;
  let trustSum = 0;
  let grudgeSum = 0;
  let matchCount = 0;
  let bestTick = -1;
  let bestCode = 0;

  for (let i = 0; i < pool.count; i += 1) {
    const code = pool.kindCodes[i];
    if (code === 0 || pool.factionIds[i] !== safeFaction) continue;
    const intensity = clampFinite(pool.intensities[i], 0, 1, 0.5);
    const evTick = pool.ticks[i];
    const weight = intensity * computeDecayFactor(evTick, evalTick);
    trustSum += weight * KIND_TRUST_WEIGHT[code];
    grudgeSum += weight * KIND_GRUDGE_WEIGHT[code];
    matchCount += 1;
    if (evTick >= bestTick) {
      bestTick = evTick;
      bestCode = code;
    }
  }

  const trust = clampFinite(trustSum, 0, 1, 0);
  const grudge = clampFinite(grudgeSum, 0, 1, 0);
  out.trustBias = trust;
  out.grudgeBias = grudge;
  out.netDisposition = clampFinite(trust - grudge, -1, 1, 0);
  out.memoryCount = matchCount;
  out.lastEventKind = CODE_TO_KIND[bestCode] ?? null;
  out.lastEventLineFa = FACTION_MEMORY_LINES_BY_CODE[bestCode] ?? '';
  return out;
}

// ---------------------------------------------------------------------------
// Emergent 4-Phase Drama Director Stepper (Zero-Allocation)
// ---------------------------------------------------------------------------

/**
 * Advances the offline 4-phase drama pacing director strictly in-place.
 *
 * State cycle:
 *   `calm_foundation` -> `rising_tension` -> `dramatic_peak` -> `recovery_boon` -> `calm_foundation`
 *
 * Safety invariants:
 * - Hard-locked in `calm_foundation` at `mainHouseLevel <= 1`.
 * - Honors `STORYTELLER_MAX_CRISES_24H = 4` and `STORYTELLER_SOFT_LOCK_ECONOMY_FLOOR = 0.25`.
 * - Enforces a mandatory `recovery_boon` breather with low `crisisThrottleMultiplier`
 *   immediately after every `dramatic_peak`.
 */
export function stepEmergentStorytellerInPlace(
  buffer: StorytellerRuntimeBuffer,
  input: StorytellerStepInput | null | undefined,
  dt: number,
): StorytellerRuntimeBuffer {
  const safeDt = clampFinite(dt, 0, STORYTELLER_MAX_DT_SEC, 0);
  const level = Math.floor(clampFinite(input?.mainHouseLevel, 1, 5, 1));
  buffer.lastMainHouseLevel = level;
  buffer.totalSteps += 1;

  const rawTick = input?.tick;
  if (typeof rawTick === 'number' && Number.isFinite(rawTick) && rawTick >= 0) {
    const floored = Math.floor(rawTick);
    if (floored > buffer.currentTick) {
      buffer.currentTick = floored;
    }
  } else if (safeDt > 0) {
    buffer.currentTick += 1;
  }

  // Decay narrative memory weights in-place before evaluating tension
  refreshMemoryDecayInPlace(buffer);

  // Strict Lv.1 Calm Rule: hard-lock to `calm_foundation`, zero crisis pressure
  if (level <= 1) {
    buffer.lv1Locked = true;
    buffer.pacingPhase = 'calm_foundation';
    buffer.recoveryRemainingSec = 0;
    buffer.crisisThrottleMultiplier = 0;
    buffer.boonOpportunityWeight = 0.65;
    buffer.phaseElapsedSec = clampFinite(buffer.phaseElapsedSec + safeDt, 0, 1_000_000, 0);
    // Gentle non-threatening tension ceiling at Lv.1
    const lv1Target = clampFinite(8 + buffer.dominantGrudgeBias * 8, 4, 18, 10);
    const lv1Alpha = safeDt > 0 ? clampFinite(1 - Math.exp(-safeDt * 0.4), 0.05, 1, 0.2) : 0;
    buffer.tensionScore = clampFinite(
      buffer.tensionScore + (lv1Target - buffer.tensionScore) * lv1Alpha,
      0,
      20,
      10,
    );
    buffer.tensionIndex = clampFinite(buffer.tensionScore / 100, 0, 0.2, 0.1);
    buffer.ticksSinceLastCrisis = Math.min(9999, buffer.ticksSinceLastCrisis + 1);
    buffer.lowTensionStreak = 0;
    return buffer;
  }

  buffer.lv1Locked = false;

  const econ = clampFinite(input?.economyHealth, 0, 1, 0.6);
  const security = clampFinite(input?.security, 0, 1, 0.6);
  const happiness = clampFinite(input?.happiness, 0, 1, 0.6);
  const warCount = Math.floor(clampFinite(input?.warCount, 0, 500, 0));
  const alliedCount = Math.floor(clampFinite(input?.alliedCount, 0, 500, 0));
  const tradeCount = Math.floor(clampFinite(input?.tradeCount, 0, 500, 0));
  const climateStress = clampFinite(input?.climateStress, 0, 1, 0.1);
  const nesyanPresence = clampFinite(input?.nesyanPresence, 0, 1, 0.05);
  const crisesInLast24h = Math.floor(clampFinite(input?.crisesInLast24h, 0, 64, 0));
  const activeCrisis = Boolean(input?.activeCrisis);

  const softLockProtected = econ < STORYTELLER_SOFT_LOCK_ECONOMY_FLOOR;
  const crisisCapReached = crisesInLast24h >= STORYTELLER_MAX_CRISES_24H;
  const crisesBlocked = softLockProtected || crisisCapReached;

  // Deterministic tension driver in [0..100]
  const warPressure = clampFinite(warCount * 14, 0, 42, 0);
  const securityGap = clampFinite((1 - security) * 28, 0, 28, 0);
  const moraleGap = clampFinite((1 - happiness) * 14, 0, 14, 0);
  const climatePressure = clampFinite(climateStress * 26, 0, 26, 0);
  const nesyanPressure = level >= 3 ? clampFinite(nesyanPresence * 24, 0, 24, 0) : 0;
  const econStress = econ < 0.45 ? clampFinite((0.45 - econ) * 40, 0, 18, 0) : 0;
  const memoryGrudgeDrag = clampFinite(buffer.dominantGrudgeBias * 14, 0, 14, 0);
  const memoryTrustRelief = clampFinite(buffer.dominantTrustBias * 12, 0, 12, 0);
  const diplomaticRelief = clampFinite(alliedCount * 3.5 + tradeCount * 1.8, 0, 22, 0);

  let targetTension = clampFinite(
    warPressure +
      securityGap +
      moraleGap +
      climatePressure +
      nesyanPressure +
      econStress +
      memoryGrudgeDrag -
      diplomaticRelief -
      memoryTrustRelief +
      (activeCrisis ? 25 : 0),
    0,
    100,
    12,
  );

  // During mandatory recovery breather, pull tension down calmly
  if (buffer.pacingPhase === 'recovery_boon') {
    targetTension = Math.min(targetTension * 0.32, 26);
  }

  const alpha = safeDt > 0 ? clampFinite(1 - Math.exp(-safeDt * 0.55), 0.05, 1, 0.25) : 0;
  buffer.tensionScore = clampFinite(
    buffer.tensionScore + (targetTension - buffer.tensionScore) * alpha,
    0,
    100,
    12,
  );
  buffer.phaseElapsedSec = clampFinite(buffer.phaseElapsedSec + safeDt, 0, 1_000_000, 0);

  // 4-Phase State Machine with mandatory recovery_boon breather
  switch (buffer.pacingPhase) {
    case 'calm_foundation': {
      if ((buffer.tensionScore >= 38 && buffer.phaseElapsedSec >= 4) || (activeCrisis && !crisesBlocked)) {
        buffer.pacingPhase = 'rising_tension';
        buffer.phaseElapsedSec = 0;
        buffer.crisisThrottleMultiplier = crisesBlocked ? 0 : 0.65;
        buffer.boonOpportunityWeight = 0.25;
      } else {
        buffer.crisisThrottleMultiplier = crisesBlocked ? 0 : 0.35;
        buffer.boonOpportunityWeight = 0.55;
      }
      break;
    }

    case 'rising_tension': {
      if (
        !crisesBlocked &&
        ((buffer.tensionScore >= 68 && buffer.phaseElapsedSec >= 4) || activeCrisis)
      ) {
        buffer.pacingPhase = 'dramatic_peak';
        buffer.phaseElapsedSec = 0;
        buffer.recoveryRemainingSec = 0;
        buffer.crisisThrottleMultiplier = 1.0;
        buffer.boonOpportunityWeight = 0.08;
      } else if (!activeCrisis && (buffer.tensionScore < 24 || crisesBlocked) && buffer.phaseElapsedSec >= 8) {
        buffer.pacingPhase = 'calm_foundation';
        buffer.phaseElapsedSec = 0;
        buffer.crisisThrottleMultiplier = crisesBlocked ? 0 : 0.35;
        buffer.boonOpportunityWeight = 0.55;
      } else {
        buffer.crisisThrottleMultiplier = crisesBlocked ? 0 : 0.65;
        buffer.boonOpportunityWeight = 0.25;
      }
      break;
    }

    case 'dramatic_peak': {
      const shouldRecover =
        crisesBlocked ||
        (!activeCrisis && buffer.phaseElapsedSec >= STORYTELLER_PEAK_MAX_SEC) ||
        (!activeCrisis && buffer.tensionScore < 52 && buffer.phaseElapsedSec >= 4);

      if (shouldRecover) {
        buffer.pacingPhase = 'recovery_boon';
        buffer.phaseElapsedSec = 0;
        buffer.recoveryRemainingSec = STORYTELLER_DEFAULT_RECOVERY_SEC;
        buffer.peaksSurvivedCount += 1;
        buffer.crisisThrottleMultiplier = crisesBlocked ? 0 : 0.15;
        buffer.boonOpportunityWeight = 0.9;
      } else {
        buffer.crisisThrottleMultiplier = 1.0;
        buffer.boonOpportunityWeight = 0.08;
      }
      break;
    }

    case 'recovery_boon': {
      buffer.recoveryRemainingSec = Math.max(0, buffer.recoveryRemainingSec - safeDt);
      if (buffer.recoveryRemainingSec <= 0) {
        buffer.pacingPhase = 'calm_foundation';
        buffer.phaseElapsedSec = 0;
        buffer.tensionScore = Math.min(buffer.tensionScore, 28);
        buffer.crisisThrottleMultiplier = crisesBlocked ? 0 : 0.35;
        buffer.boonOpportunityWeight = 0.55;
      } else {
        buffer.crisisThrottleMultiplier = crisesBlocked ? 0 : 0.15;
        buffer.boonOpportunityWeight = 0.9;
      }
      break;
    }
  }

  // Keep normalized tensionIndex & pacing counters synchronized in-place
  if (
    typeof input?.cityHealth === 'number' ||
    typeof input?.resourceRatio === 'number' ||
    typeof input?.ecosystemDanger === 'number' ||
    typeof input?.recentDefeatWeight === 'number' ||
    typeof input?.combatIntensity === 'number' ||
    typeof input?.dungeonPressure === 'number'
  ) {
    const rawT = computeRawTension({
      cityHealth: input?.cityHealth ?? (security * 0.5 + happiness * 0.5),
      resourceRatio: input?.resourceRatio ?? econ,
      ecosystemDanger: input?.ecosystemDanger ?? climateStress,
      recentDefeatWeight: input?.recentDefeatWeight ?? buffer.dominantGrudgeBias,
      combatIntensity: input?.combatIntensity ?? clampFinite(warCount * 0.25, 0, 1, 0),
      dungeonPressure: input?.dungeonPressure ?? nesyanPresence,
    });
    buffer.tensionIndex = smoothTensionIndex(buffer.tensionIndex, rawT);
  } else {
    buffer.tensionIndex = clampFinite(buffer.tensionScore / 100, 0, 1, 0.1);
  }

  if (buffer.pacingPhase === 'dramatic_peak') {
    buffer.ticksSinceLastCrisis = 0;
  } else {
    buffer.ticksSinceLastCrisis = Math.min(9999, buffer.ticksSinceLastCrisis + 1);
  }

  if (buffer.tensionIndex < 0.3) {
    buffer.lowTensionStreak = Math.min(9999, buffer.lowTensionStreak + 1);
  } else {
    buffer.lowTensionStreak = 0;
  }

  return buffer;
}

// ---------------------------------------------------------------------------
// Unified Command Room Tension Formula, 16-Slot Player Memory & Utility Director
// ---------------------------------------------------------------------------

export interface RawTensionTelemetry {
  readonly cityHealth?: number | null;
  readonly resourceRatio?: number | null;
  readonly ecosystemDanger?: number | null;
  readonly recentDefeatWeight?: number | null;
  readonly combatIntensity?: number | null;
  readonly dungeonPressure?: number | null;
}

/**
 * Exact Command Room formula:
 * T_raw = clamp(0.24(1 - H_city) + 0.16(1 - R_res) + 0.16*D_eco + 0.18*L_recent + 0.14*I_combat + 0.12*P_dungeon, 0, 1)
 */
export function computeRawTension(input: RawTensionTelemetry | null | undefined): number {
  const hCity = clampFinite(input?.cityHealth, 0, 1, 0.75);
  const rRes = clampFinite(input?.resourceRatio, 0, 1, 0.75);
  const dEco = clampFinite(input?.ecosystemDanger, 0, 1, 0.1);
  const lRecent = clampFinite(input?.recentDefeatWeight, 0, 1, 0);
  const iCombat = clampFinite(input?.combatIntensity, 0, 1, 0);
  const pDungeon = clampFinite(input?.dungeonPressure, 0, 1, 0);
  const raw =
    0.24 * (1 - hCity) +
    0.16 * (1 - rRes) +
    0.16 * dEco +
    0.18 * lRecent +
    0.14 * iCombat +
    0.12 * pDungeon;
  return clampFinite(raw, 0, 1, 0.1);
}

/**
 * Exponential smoothing: T_t = T_{t-1} + 0.18 * (T_raw - T_{t-1})
 */
export function smoothTensionIndex(prevTension: number, rawTension: number): number {
  const prev = clampFinite(prevTension, 0, 1, 0.1);
  const raw = clampFinite(rawTension, 0, 1, 0.1);
  return clampFinite(prev + STORYTELLER_TENSION_ALPHA * (raw - prev), 0, 1, 0.1);
}

export interface UtilityEventSpec {
  readonly code: DirectorUtilityEventCode;
  readonly baseWeight: number;
  readonly minLevel: number;
  readonly requiresNonPeak: boolean;
}

export const UTILITY_EVENT_TABLE: readonly UtilityEventSpec[] = Object.freeze([
  Object.freeze({ code: DIRECTOR_UTILITY_EVENT_CODES.MERCY_BOON, baseWeight: 1.0, minLevel: 1, requiresNonPeak: false }),
  Object.freeze({ code: DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_SURPRISE, baseWeight: 0.3, minLevel: 1, requiresNonPeak: true }),
  Object.freeze({ code: DIRECTOR_UTILITY_EVENT_CODES.RELIC_DISCOVERY, baseWeight: 0.28, minLevel: 1, requiresNonPeak: true }),
  Object.freeze({ code: DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_HAZARD, baseWeight: 0.44, minLevel: 2, requiresNonPeak: true }),
  Object.freeze({ code: DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN, baseWeight: 0.58, minLevel: 3, requiresNonPeak: false }),
  Object.freeze({ code: DIRECTOR_UTILITY_EVENT_CODES.BOSS_VENDETTA, baseWeight: 0.38, minLevel: 2, requiresNonPeak: false }),
  Object.freeze({ code: DIRECTOR_UTILITY_EVENT_CODES.FACTION_DIPLOMACY, baseWeight: 0.42, minLevel: 3, requiresNonPeak: false }),
  Object.freeze({ code: DIRECTOR_UTILITY_EVENT_CODES.EVENT_HORIZON, baseWeight: 0.72, minLevel: 5, requiresNonPeak: false }),
]);

/**
 * Records a player-side narrative milestone/defeat into the 16-slot SoA ring buffer in-place.
 */
export function recordPlayerNarrativeMemoryInPlace(
  buffer: StorytellerRuntimeBuffer,
  eventCode: PlayerMemoryEventCode,
  targetId: number,
  tick?: number,
): StorytellerRuntimeBuffer {
  const code = Math.floor(clampFinite(eventCode, 0, 255, 0));
  if (code === PLAYER_MEMORY_EVENT_CODES.NONE) return buffer;
  const idx = buffer.playerMemoryCursor;
  const safeTarget = Number.isFinite(targetId) ? Math.trunc(targetId) : 0;
  const safeTick =
    typeof tick === 'number' && Number.isFinite(tick) && tick >= 0
      ? Math.floor(tick)
      : buffer.currentTick;

  buffer.playerMemoryCodes[idx] = code;
  buffer.playerMemoryTargetIds[idx] = safeTarget;
  buffer.playerMemoryTicks[idx] = safeTick;
  buffer.playerMemoryCursor = (idx + 1) % PLAYER_NARRATIVE_MEMORY_CAPACITY;
  if (buffer.playerMemoryCount < PLAYER_NARRATIVE_MEMORY_CAPACITY) {
    buffer.playerMemoryCount += 1;
  }
  return buffer;
}

/**
 * Finds the most recent matching targetId in the 16-slot player narrative memory ring buffer.
 * Returns 0 if no matching memory exists.
 */
export function findLatestPlayerMemoryTargetId(
  buffer: StorytellerRuntimeBuffer,
  eventCode: PlayerMemoryEventCode,
): number {
  let bestTick = -1;
  let bestTarget = 0;
  const count = Math.min(buffer.playerMemoryCount, PLAYER_NARRATIVE_MEMORY_CAPACITY);
  for (let i = 0; i < count; i += 1) {
    if (buffer.playerMemoryCodes[i] === eventCode) {
      const t = buffer.playerMemoryTicks[i];
      if (t >= bestTick) {
        bestTick = t;
        bestTarget = buffer.playerMemoryTargetIds[i];
      }
    }
  }
  return bestTarget;
}

function isRecentUtilityEvent(buffer: StorytellerRuntimeBuffer, code: number): boolean {
  for (let i = 0; i < STORYTELLER_RECENT_EVENT_HISTORY; i += 1) {
    if (buffer.recentEventIds[i] === code) return true;
  }
  return false;
}

function pushRecentUtilityEventInPlace(buffer: StorytellerRuntimeBuffer, code: number): void {
  if (code === DIRECTOR_UTILITY_EVENT_CODES.NO_OP) return;
  buffer.recentEventIds[buffer.recentEventWriteCursor] = code;
  buffer.recentEventWriteCursor =
    (buffer.recentEventWriteCursor + 1) % STORYTELLER_RECENT_EVENT_HISTORY;
}

export interface DirectorDecisionOut {
  pacingPhase: StorytellerPacingPhase;
  tensionIndex: number;
  utilityEventCode: DirectorUtilityEventCode;
  utilityScore: number;
  linkedMemoryTargetId: number;
  storyYielded: boolean;
  mercyGuardTriggered: boolean;
  antiBoredomTriggered: boolean;
  crisisBlocked: boolean;
}

export function createDirectorDecisionOut(): DirectorDecisionOut {
  return {
    pacingPhase: 'calm_foundation',
    tensionIndex: 0.1,
    utilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.NO_OP,
    utilityScore: 0,
    linkedMemoryTargetId: 0,
    storyYielded: false,
    mercyGuardTriggered: false,
    antiBoredomTriggered: false,
    crisisBlocked: true,
  };
}

export interface DirectorEvaluateInput {
  readonly mainHouseLevel?: number | null;
  readonly cityHealth?: number | null;
  readonly economyHealth?: number | null;
  readonly resourceRatio?: number | null;
  readonly ecosystemDanger?: number | null;
  readonly recentDefeatWeight?: number | null;
  readonly combatIntensity?: number | null;
  readonly dungeonPressure?: number | null;
  readonly nesyanPresence?: number | null;
  readonly crisesInLast24h?: number | null;
  readonly activeCrisis?: boolean | null;
  readonly mainStoryBeatActive?: boolean | null;
  readonly factionDiplomacyShift?: boolean | null;
  readonly evolutionStage?: number | null;
}

/**
 * Zero-Allocation Utility Director Evaluator.
 * Enforces:
 * - Story Yield (mainStoryBeatActive === true -> NO_OP)
 * - Mercy Guard (cityHealth < 0.25 || economyHealth < 0.25 -> recovery_boon + MERCY_BOON 1.0)
 * - Strict Lv.1 Calm Lock (no PEAK_CRISIS at Lv.1)
 * - Anti-Boredom Discovery (lowTensionStreak >= 10 -> +0.55 ECOSYSTEM_SURPRISE / RELIC_DISCOVERY)
 * - Vendetta Memory Link (DEFEAT_BOSS in 16-slot ring -> +0.42 BOSS_VENDETTA with linkedMemoryTargetId)
 * - Consecutive Crisis Guard (ticksSinceLastCrisis < 8 or crisesInLast24h >= 4 -> blocks CRISIS_FOREWARN)
 */
export function evaluateDirectorDecisionInto(
  buffer: StorytellerRuntimeBuffer,
  input: DirectorEvaluateInput | null | undefined,
  out: DirectorDecisionOut,
): DirectorDecisionOut {
  const level = Math.floor(clampFinite(input?.mainHouseLevel, 1, 5, 1));
  const cityHealth = clampFinite(input?.cityHealth, 0, 1, 0.75);
  const econHealth = clampFinite(input?.economyHealth, 0, 1, 0.75);
  const nesyan = clampFinite(input?.nesyanPresence, 0, 1, 0);
  const crises24h = Math.floor(clampFinite(input?.crisesInLast24h, 0, 64, 0));
  const activeCrisis = Boolean(input?.activeCrisis);
  const storyBeat = Boolean(input?.mainStoryBeatActive);
  const diplomacyShift = Boolean(input?.factionDiplomacyShift);
  const evoStage = Math.floor(clampFinite(input?.evolutionStage, 1, 6, 1));

  const rawT = computeRawTension(input);
  buffer.tensionIndex = smoothTensionIndex(buffer.tensionIndex, rawT);
  const t = buffer.tensionIndex;

  if (t < 0.3) {
    buffer.lowTensionStreak = Math.min(9999, buffer.lowTensionStreak + 1);
  } else {
    buffer.lowTensionStreak = 0;
  }

  out.tensionIndex = t;
  out.storyYielded = false;
  out.mercyGuardTriggered = false;
  out.antiBoredomTriggered = false;
  out.linkedMemoryTargetId = 0;

  const mercyNeeded =
    cityHealth < STORYTELLER_SOFT_LOCK_ECONOMY_FLOOR ||
    econHealth < STORYTELLER_SOFT_LOCK_ECONOMY_FLOOR;
  const crisisBlocked =
    level <= 1 ||
    mercyNeeded ||
    crises24h >= STORYTELLER_MAX_CRISES_24H ||
    buffer.ticksSinceLastCrisis < STORYTELLER_MIN_RELIEF_TICKS;
  out.crisisBlocked = crisisBlocked;

  // 1. Story Yield Guard: main story beat always has right-of-way
  if (storyBeat) {
    out.pacingPhase = buffer.pacingPhase;
    out.utilityEventCode = DIRECTOR_UTILITY_EVENT_CODES.NO_OP;
    out.utilityScore = 0;
    out.storyYielded = true;
    buffer.lastUtilityEventCode = DIRECTOR_UTILITY_EVENT_CODES.NO_OP;
    buffer.linkedMemoryTargetId = 0;
    return out;
  }

  // 2. Mercy Guard: hard block PEAK_CRISIS and immediately issue MERCY_BOON (score 1.0)
  if (mercyNeeded) {
    buffer.pacingPhase = 'recovery_boon';
    buffer.recoveryRemainingSec = STORYTELLER_DEFAULT_RECOVERY_SEC;
    buffer.crisisThrottleMultiplier = 0;
    buffer.boonOpportunityWeight = 1.0;
    buffer.ticksSinceLastCrisis = Math.min(9999, buffer.ticksSinceLastCrisis + 1);
    buffer.lastUtilityEventCode = DIRECTOR_UTILITY_EVENT_CODES.MERCY_BOON;
    buffer.linkedMemoryTargetId = 0;

    out.pacingPhase = 'recovery_boon';
    out.utilityEventCode = DIRECTOR_UTILITY_EVENT_CODES.MERCY_BOON;
    out.utilityScore = 1.0;
    out.mercyGuardTriggered = true;
    return out;
  }

  // 3. Anti-Boredom Discovery Guard (T < 0.30 for 10+ consecutive ticks)
  if (buffer.lowTensionStreak >= STORYTELLER_MAX_LOW_TENSION_TICKS && !activeCrisis) {
    buffer.pacingPhase = 'calm_foundation';
    const surpriseRecent = isRecentUtilityEvent(buffer, DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_SURPRISE);
    const chosenCode = surpriseRecent
      ? DIRECTOR_UTILITY_EVENT_CODES.RELIC_DISCOVERY
      : DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_SURPRISE;
    const score = clampFinite(0.3 + 0.55, 0, 1, 0.85);
    const savedEcoTarget = findLatestPlayerMemoryTargetId(buffer, PLAYER_MEMORY_EVENT_CODES.SAVED_ECOSYSTEM);

    pushRecentUtilityEventInPlace(buffer, chosenCode);
    buffer.lowTensionStreak = 0;
    buffer.lastUtilityEventCode = chosenCode;
    buffer.linkedMemoryTargetId = savedEcoTarget;
    buffer.ticksSinceLastCrisis = Math.min(9999, buffer.ticksSinceLastCrisis + 1);

    out.pacingPhase = 'calm_foundation';
    out.utilityEventCode = chosenCode;
    out.utilityScore = score;
    out.linkedMemoryTargetId = savedEcoTarget;
    out.antiBoredomTriggered = true;
    return out;
  }

  // 4. Score static UTILITY_EVENT_TABLE (Zero-Allocation loop)
  const bossMemoryTarget = findLatestPlayerMemoryTargetId(buffer, PLAYER_MEMORY_EVENT_CODES.DEFEAT_BOSS);
  let bestCode: DirectorUtilityEventCode = DIRECTOR_UTILITY_EVENT_CODES.NO_OP;
  let bestScore = 0;
  let bestTargetId = 0;

  for (let i = 0; i < UTILITY_EVENT_TABLE.length; i += 1) {
    const spec = UTILITY_EVENT_TABLE[i];
    if (level < spec.minLevel) continue;
    if (spec.code === DIRECTOR_UTILITY_EVENT_CODES.MERCY_BOON) continue;

    let score = 0;
    let targetId = 0;

    switch (spec.code) {
      case DIRECTOR_UTILITY_EVENT_CODES.EVENT_HORIZON: {
        if ((level >= 5 || evoStage >= 6) && nesyan >= 0.85) {
          score = spec.baseWeight + clampFinite(nesyan * 0.25, 0, 0.25, 0);
        }
        break;
      }
      case DIRECTOR_UTILITY_EVENT_CODES.BOSS_VENDETTA: {
        if (bossMemoryTarget > 0 && !crisisBlocked && (t >= 0.55 || buffer.pacingPhase === 'dramatic_peak')) {
          score = spec.baseWeight + 0.42;
          targetId = bossMemoryTarget;
        }
        break;
      }
      case DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN: {
        if (!crisisBlocked && !activeCrisis && t >= 0.68) {
          score = spec.baseWeight + clampFinite((t - 0.68) * 0.9, 0, 0.35, 0);
        }
        break;
      }
      case DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_HAZARD: {
        const ecoDanger = clampFinite(input?.ecosystemDanger, 0, 1, 0);
        if (t >= 0.45 && t < 0.68 && ecoDanger >= 0.35) {
          score = spec.baseWeight + ecoDanger * 0.3;
        }
        break;
      }
      case DIRECTOR_UTILITY_EVENT_CODES.FACTION_DIPLOMACY: {
        if (diplomacyShift && level >= 3) {
          score = spec.baseWeight + 0.28;
        }
        break;
      }
      case DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_SURPRISE:
      case DIRECTOR_UTILITY_EVENT_CODES.RELIC_DISCOVERY: {
        if (t < 0.45 && !activeCrisis) {
          score = spec.baseWeight;
        }
        break;
      }
      default:
        break;
    }

    if (score > 0 && isRecentUtilityEvent(buffer, spec.code)) {
      score *= 0.45;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCode = spec.code;
      bestTargetId = targetId;
    }
  }

  // Update pacing phase cleanly
  if (bestCode === DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN) {
    buffer.pacingPhase = 'dramatic_peak';
    buffer.ticksSinceLastCrisis = 0;
  } else {
    buffer.ticksSinceLastCrisis = Math.min(9999, buffer.ticksSinceLastCrisis + 1);
    if (level <= 1) {
      buffer.pacingPhase = 'calm_foundation';
    } else if (t >= 0.45 && t < 0.68) {
      buffer.pacingPhase = 'rising_tension';
    } else if (t < 0.35 && buffer.pacingPhase !== 'recovery_boon') {
      buffer.pacingPhase = 'calm_foundation';
    }
  }

  if (bestCode !== DIRECTOR_UTILITY_EVENT_CODES.NO_OP) {
    pushRecentUtilityEventInPlace(buffer, bestCode);
  }
  buffer.lastUtilityEventCode = bestCode;
  buffer.linkedMemoryTargetId = bestTargetId;

  out.pacingPhase = buffer.pacingPhase;
  out.utilityEventCode = bestCode;
  out.utilityScore = clampFinite(bestScore, 0, 1, 0);
  out.linkedMemoryTargetId = bestTargetId;
  return out;
}

// ---------------------------------------------------------------------------
// Zero-Allocation Pulse Summary & Persian Insight Resolver
// ---------------------------------------------------------------------------

/**
 * Copies the current storyteller pacing state and latest effective faction memory
 * into `out` in-place using pre-allocated frozen Persian strings (Zero-Allocation).
 */
export function summarizeStorytellerPulseInto(
  buffer: StorytellerRuntimeBuffer,
  out: StorytellerPulseSummaryOut,
): StorytellerPulseSummaryOut {
  const pool = buffer.memoryPool;
  const lastIdx = pool.lastWrittenIndex;
  const hasLast = lastIdx >= 0 && lastIdx < pool.count && pool.kindCodes[lastIdx] > 0;
  const lastCode = hasLast ? pool.kindCodes[lastIdx] : 0;
  const phase = buffer.pacingPhase;
  const phaseLineFa = STORYTELLER_PHASE_LINES_FA[phase];
  const lastMemoryLineFa = FACTION_MEMORY_LINES_BY_CODE[lastCode] ?? '';

  out.pacingPhase = phase;
  out.phaseLabelFa = STORYTELLER_PHASE_LABELS_FA[phase];
  out.tensionScore = clampFinite(buffer.tensionScore, 0, 100, 10);
  out.crisisThrottleMultiplier = clampFinite(buffer.crisisThrottleMultiplier, 0, 1, 0);
  out.boonOpportunityWeight = clampFinite(buffer.boonOpportunityWeight, 0, 1, 0.5);
  out.recoveryRemainingSec = clampFinite(buffer.recoveryRemainingSec, 0, 3600, 0);
  out.lv1Locked = Boolean(buffer.lv1Locked);
  out.memoryCount = pool.count;
  out.dominantTrustBias = clampFinite(buffer.dominantTrustBias, 0, 1, 0);
  out.dominantGrudgeBias = clampFinite(buffer.dominantGrudgeBias, 0, 1, 0);
  out.lastMemoryKind = CODE_TO_KIND[lastCode] ?? null;
  out.lastMemoryFactionId = hasLast ? pool.factionIds[lastIdx] : '';
  out.phaseLineFa = phaseLineFa;
  out.lastMemoryLineFa = lastMemoryLineFa;
  out.headlineFa = COMBINED_INSIGHT_TABLE_FA[PHASE_INDEX[phase] * COMBINED_INSIGHT_STRIDE + lastCode];

  return out;
}

/**
 * Returns a single concise pure-Persian insight describing world pacing and latest
 * effective faction memory. Strictly returns `null` at `mainHouseLevel <= 1`
 * (Lv.1 Calm Rule) or when `pulse` is absent. Zero string allocation at runtime.
 */
export function resolveStorytellerInsightFa(
  pulse: StorytellerPulseSummaryOut | null | undefined,
  mainHouseLevel: number | null | undefined,
): string | null {
  if (!pulse) return null;
  if (typeof mainHouseLevel !== 'number' || !Number.isFinite(mainHouseLevel)) return null;
  if (Math.floor(mainHouseLevel) < 2) return null;
  if (pulse.lv1Locked) return null;

  const pIdx = PHASE_INDEX[pulse.pacingPhase] ?? 0;
  const mCode = pulse.lastMemoryKind ? resolveKindCode(pulse.lastMemoryKind) : 0;
  return COMBINED_INSIGHT_TABLE_FA[pIdx * COMBINED_INSIGHT_STRIDE + mCode] ?? STORYTELLER_PHASE_LINES_FA.calm_foundation;
}
