/**
 * Pure, deterministic, offline-first Real-Time Crisis Lifecycle & 24h Pacing Engine.
 *
 * Transforms crises from 1-click popups into tangible 3-phase world events:
 *   1) `forewarning` (3 real minutes) — warning & preparation, neutral economy modifiers
 *   2) `active` (up to 15 real minutes) — tangible impact on energy, population growth & morale,
 *      mitigated early by player strategy + real city actions (build, inject, decree, monuments)
 *   3) `resolved` — either `mitigated_early` (resilience reward) or `controlled_timeout` (no soft-lock)
 *
 * Enforces:
 * - Max 5 crises per rolling 24 real hours (`86_400_000 ms`)
 * - Minimum 4h cooldown between crises (with deterministic jitter up to 5.5h -> 4–5/day)
 * - 15-minute new-session calm grace period
 * - Zero `NaN` / `Infinity`, zero side effects on import, 100% `schemaVersion: 2` compatible.
 */

import type { CrisisChoice, CrisisEvent } from '../data/crisisDeck';
import type { PlanetResources } from '../types/game';
import {
  loadResilientSaveWithFallback,
  writeResilientSaveWithBackup,
} from './localSaveResilienceEngine';

export const CRISIS_24H_WINDOW_MS = 24 * 60 * 60 * 1000;
export const MAX_CRISES_PER_24H = 5;
export const MIN_CRISIS_COOLDOWN_MS = 4 * 60 * 60 * 1000;
export const MAX_CRISIS_COOLDOWN_MS = 5.5 * 60 * 60 * 1000;
export const NEW_SESSION_GRACE_MS = 15 * 60 * 1000;
export const FOREWARNING_DURATION_MS = 3 * 60 * 1000;
export const ACTIVE_CRISIS_DURATION_MS = 15 * 60 * 1000;
export const CRISIS_PACING_SCHEMA_VERSION = 2 as const;

const STORAGE_KEY_PREFIX = 'takvin_real_time_crisis_pacing_v2_';
const MAX_RECENT_CRISIS_IDS = 4;

export type CrisisLifecyclePhase = 'forewarning' | 'active' | 'resolved';

export type CrisisMitigationActionKind =
  | 'build'
  | 'resource_inject'
  | 'policy_decree'
  | 'shushtar_or_monument';

export interface CrisisEconomyImpact {
  energyRateMultiplier: number;
  populationGrowthMultiplier: number;
  moralePenalty: number;
}

export interface ActiveTangibleCrisis {
  id: string;
  crisisEvent: CrisisEvent;
  phase: CrisisLifecyclePhase;
  startedAtMs: number;
  phaseEndsAtMs: number;
  mitigationProgress: number;
  chosenStrategyId?: string;
  severityMultiplier: number;
  economyImpact: CrisisEconomyImpact;
  mitigationHintFa: string;
  resolutionOutcome?: 'mitigated_early' | 'controlled_timeout';
}

export interface CrisisPacingPersistedState {
  schemaVersion?: 2;
  crisisTimestamps24h: number[];
  nextEligibleAtMs: number;
  activeCrisis: ActiveTangibleCrisis | null;
  recentCrisisIds: string[];
}

export interface CrisisResolutionSummary {
  outcome: 'mitigated_early' | 'controlled_timeout';
  stabilityDelta: number;
  resilienceGoldReward: number;
  resilienceEnergyReward: number;
  resilienceXpReward: number;
  summaryFa: string;
}

export interface CrisisStrategyPreview {
  choiceId: 'left' | 'right';
  progressBoost: number;
  severityMultiplier: number;
  meetsRequirement: boolean;
  energyCost: number;
  goldCost: number;
}

export const NEUTRAL_CRISIS_ECONOMY_IMPACT: Readonly<CrisisEconomyImpact> = Object.freeze({
  energyRateMultiplier: 1,
  populationGrowthMultiplier: 1,
  moralePenalty: 0,
});

const DEFAULT_ACTION_MITIGATION_AMOUNTS: Readonly<Record<CrisisMitigationActionKind, number>> =
  Object.freeze({
    build: 25,
    resource_inject: 20,
    policy_decree: 22,
    shushtar_or_monument: 35,
  });

const MITIGATION_HINTS_BY_TEMPLATE_FA: Readonly<Record<string, string>> = Object.freeze({
  crisis_virus:
    'در زمان آماده‌سازی و فاز فعال، سازه درمانی یا انرژی بسازید، فرمان بزرگان صادر کنید یا منابع بفرستید.',
  crisis_reactor:
    'با ساخت سازه انرژی، یاری‌رسانی در دفاع شهر یا تکمیل سازه آبی شوشتر، کوره را آرام کنید.',
  crisis_uprising:
    'فرمان بزرگان صادر کنید، بنای تازه‌ای بسازید یا منابع رفاهی بفرستید تا آرامش بازگردد.',
  crisis_famine_collapse:
    'مزرعه و قنات/شوشتر بسازید، آذوقه بفرستید و با فرمان بزرگان آرامش را به شهر بازگردانید.',
  crisis_mutiny:
    'راهبرد دفاعی برگزینید و با ساخت بنا آرامش را به شهر بازگردانید.',
});

const DEFAULT_MITIGATION_HINT_FA =
  'با انتخاب راهبرد در دفاع شهر، ساخت بنا، فرمان بزرگان یا یاری‌رسانی فوری، آرامش را به ۱۰۰٪ برسانید.';

function safeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function sanitizeNowMs(nowMs: unknown, fallback = 0): number {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs) || nowMs < 0) {
    return fallback;
  }
  return Math.floor(nowMs);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Computes a deterministic cooldown in [MIN_CRISIS_COOLDOWN_MS, MAX_CRISIS_COOLDOWN_MS]
 * so natural pacing produces ~4 to 5 crises in a 24-hour real-time window.
 */
export function computeDeterministicCrisisCooldownMs(
  recentCount: number,
  seedString: string,
): number {
  const safeCount = clamp(recentCount, 0, 1000, 0);
  let hash = 2166136261 ^ safeCount;
  const safeStr = typeof seedString === 'string' ? seedString : 'takvin';
  for (let i = 0; i < safeStr.length; i += 1) {
    hash ^= safeStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized01 = ((hash >>> 0) % 10000) / 10000;
  const span = MAX_CRISIS_COOLDOWN_MS - MIN_CRISIS_COOLDOWN_MS;
  return Math.round(MIN_CRISIS_COOLDOWN_MS + span * normalized01);
}

/**
 * Removes timestamps outside the rolling 24-hour real-time window (`86_400_000 ms`)
 * and filters out non-finite or corrupted entries.
 */
export function pruneOldCrisisTimestamps(
  timestamps: ReadonlyArray<number> | null | undefined,
  nowMs: number,
): number[] {
  if (!Array.isArray(timestamps) || typeof nowMs !== 'number' || !Number.isFinite(nowMs)) {
    return [];
  }
  const safeNow = Math.max(0, Math.floor(nowMs));
  const result: number[] = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const ts = timestamps[i];
    if (typeof ts !== 'number' || !Number.isFinite(ts) || ts < 0) {
      continue;
    }
    const safeTs = Math.floor(ts);
    const ageMs = safeNow - safeTs;
    if (ageMs >= 0 && ageMs < CRISIS_24H_WINDOW_MS) {
      result.push(safeTs);
    }
  }
  result.sort((a, b) => a - b);
  return result;
}

export function createInitialCrisisPacingState(
  nowMs: number = Date.now(),
): CrisisPacingPersistedState {
  const safeNow = sanitizeNowMs(nowMs, Date.now());
  return {
    schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
    crisisTimestamps24h: [],
    nextEligibleAtMs: safeNow + NEW_SESSION_GRACE_MS,
    activeCrisis: null,
    recentCrisisIds: [],
  };
}

function sanitizeEconomyImpact(
  impact: Partial<CrisisEconomyImpact> | null | undefined,
  phase: CrisisLifecyclePhase,
): CrisisEconomyImpact {
  if (phase !== 'active' || !impact || typeof impact !== 'object') {
    return { ...NEUTRAL_CRISIS_ECONOMY_IMPACT };
  }
  return {
    energyRateMultiplier: Number(
      clamp(impact.energyRateMultiplier ?? 1, 0.4, 1, 1).toFixed(3),
    ),
    populationGrowthMultiplier: Number(
      clamp(impact.populationGrowthMultiplier ?? 1, 0.4, 1, 1).toFixed(3),
    ),
    moralePenalty: Math.round(clamp(impact.moralePenalty ?? 0, 0, 40, 0)),
  };
}

export function computeActiveCrisisEconomyImpact(
  severityMultiplier: number,
  templateId?: string,
): CrisisEconomyImpact {
  const safeSeverity = clamp(severityMultiplier, 0.4, 1.0, 1.0);
  let energyWeight = 0.18;
  let popWeight = 0.2;
  let moraleMax = 10;

  if (templateId === 'crisis_virus' || templateId === 'crisis_famine_collapse') {
    popWeight = 0.24;
    energyWeight = 0.16;
    moraleMax = 10;
  } else if (templateId === 'crisis_reactor') {
    energyWeight = 0.24;
    popWeight = 0.15;
    moraleMax = 9;
  } else if (templateId === 'crisis_uprising' || templateId === 'crisis_mutiny') {
    energyWeight = 0.16;
    popWeight = 0.16;
    moraleMax = 12;
  }

  return {
    energyRateMultiplier: Number(
      clamp(1 - energyWeight * safeSeverity, 0.72, 1, 1).toFixed(3),
    ),
    populationGrowthMultiplier: Number(
      clamp(1 - popWeight * safeSeverity, 0.72, 1, 1).toFixed(3),
    ),
    moralePenalty: Math.round(clamp(moraleMax * safeSeverity, 0, 16, 0)),
  };
}

function resolveMitigationHintFa(crisisEvent: CrisisEvent): string {
  const tpl = crisisEvent.decisionTemplateId;
  if (tpl && MITIGATION_HINTS_BY_TEMPLATE_FA[tpl]) {
    return MITIGATION_HINTS_BY_TEMPLATE_FA[tpl];
  }
  return DEFAULT_MITIGATION_HINT_FA;
}

function sanitizeActiveCrisis(
  raw: unknown,
  fallbackNowMs: number,
): ActiveTangibleCrisis | null {
  if (!isPlainObject(raw) || !isPlainObject(raw.crisisEvent)) {
    return null;
  }
  const crisisEvent = raw.crisisEvent as unknown as CrisisEvent;
  if (
    typeof crisisEvent.id !== 'string' ||
    typeof crisisEvent.title !== 'string' ||
    !isPlainObject(crisisEvent.leftChoice) ||
    !isPlainObject(crisisEvent.rightChoice)
  ) {
    return null;
  }

  const rawPhase = raw.phase;
  const phase: CrisisLifecyclePhase =
    rawPhase === 'forewarning' || rawPhase === 'active' || rawPhase === 'resolved'
      ? rawPhase
      : 'active';

  const startedAtMs = sanitizeNowMs(raw.startedAtMs, fallbackNowMs);
  const defaultPhaseEnd =
    phase === 'forewarning'
      ? startedAtMs + FOREWARNING_DURATION_MS
      : startedAtMs + FOREWARNING_DURATION_MS + ACTIVE_CRISIS_DURATION_MS;
  const phaseEndsAtMs = sanitizeNowMs(raw.phaseEndsAtMs, defaultPhaseEnd);
  const mitigationProgress = Math.round(
    clamp(safeFinite(raw.mitigationProgress, 0), 0, 100, 0),
  );
  const severityMultiplier = Number(
    clamp(safeFinite(raw.severityMultiplier, 1.0), 0.4, 1.0, 1.0).toFixed(3),
  );
  const chosenStrategyId =
    typeof raw.chosenStrategyId === 'string' && raw.chosenStrategyId.trim().length > 0
      ? raw.chosenStrategyId.trim()
      : undefined;

  const economyImpact =
    phase === 'active'
      ? sanitizeEconomyImpact(
          isPlainObject(raw.economyImpact)
            ? (raw.economyImpact as Partial<CrisisEconomyImpact>)
            : computeActiveCrisisEconomyImpact(
                severityMultiplier,
                crisisEvent.decisionTemplateId,
              ),
          phase,
        )
      : { ...NEUTRAL_CRISIS_ECONOMY_IMPACT };

  const mitigationHintFa =
    typeof raw.mitigationHintFa === 'string' && raw.mitigationHintFa.trim().length > 0
      ? raw.mitigationHintFa
      : resolveMitigationHintFa(crisisEvent);

  const resolutionOutcome =
    raw.resolutionOutcome === 'mitigated_early' || raw.resolutionOutcome === 'controlled_timeout'
      ? raw.resolutionOutcome
      : undefined;

  return {
    id: typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id : crisisEvent.id,
    crisisEvent,
    phase,
    startedAtMs,
    phaseEndsAtMs,
    mitigationProgress,
    ...(chosenStrategyId ? { chosenStrategyId } : {}),
    severityMultiplier,
    economyImpact,
    mitigationHintFa,
    ...(resolutionOutcome ? { resolutionOutcome } : {}),
  };
}

export function sanitizeCrisisPacingState(
  raw: unknown,
  nowMs: number = Date.now(),
): CrisisPacingPersistedState {
  const safeNow = sanitizeNowMs(nowMs, Date.now());
  if (!isPlainObject(raw)) {
    return createInitialCrisisPacingState(safeNow);
  }

  const prunedTimestamps = pruneOldCrisisTimestamps(
    Array.isArray(raw.crisisTimestamps24h) ? (raw.crisisTimestamps24h as number[]) : [],
    safeNow,
  );

  const nextEligibleAtMs =
    typeof raw.nextEligibleAtMs === 'number' &&
    Number.isFinite(raw.nextEligibleAtMs) &&
    raw.nextEligibleAtMs >= 0
      ? Math.floor(raw.nextEligibleAtMs)
      : safeNow + NEW_SESSION_GRACE_MS;

  const activeCrisis = sanitizeActiveCrisis(raw.activeCrisis, safeNow);

  const recentCrisisIds: string[] = [];
  if (Array.isArray(raw.recentCrisisIds)) {
    for (let i = 0; i < raw.recentCrisisIds.length; i += 1) {
      const id = raw.recentCrisisIds[i];
      if (typeof id === 'string' && id.trim().length > 0) {
        recentCrisisIds.push(id.trim());
      }
    }
  }

  return {
    schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
    crisisTimestamps24h: prunedTimestamps,
    nextEligibleAtMs,
    activeCrisis,
    recentCrisisIds: recentCrisisIds.slice(-MAX_RECENT_CRISIS_IDS),
  };
}

/**
 * Checks whether a new real-time crisis can begin its `forewarning` phase:
 * - Rejects non-finite `nowMs`
 * - Blocked during tutorial / blocking modal
 * - Blocked if another crisis is currently active or forewarning
 * - Enforces max 5 crises in the rolling 24h real-time window
 * - Enforces `nextEligibleAtMs` (initial 15m grace + 4h..5.5h cooldown)
 */
export function canTriggerNewRealTimeCrisis(
  state: CrisisPacingPersistedState,
  nowMs: number,
  isTutorialOrModalBlocked: boolean,
  playerOrTownHallLevel?: number,
): boolean {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs) || nowMs < 0) {
    return false;
  }
  if (
    playerOrTownHallLevel !== undefined &&
    (!Number.isFinite(playerOrTownHallLevel) || Math.floor(playerOrTownHallLevel) < 3)
  ) {
    return false;
  }
  if (Boolean(isTutorialOrModalBlocked)) {
    return false;
  }
  if (!state || typeof state !== 'object') {
    return false;
  }
  if (state.activeCrisis && state.activeCrisis.phase !== 'resolved') {
    return false;
  }

  const safeNow = Math.floor(nowMs);
  const pruned = pruneOldCrisisTimestamps(state.crisisTimestamps24h, safeNow);
  if (pruned.length >= MAX_CRISES_PER_24H) {
    return false;
  }

  if (
    typeof state.nextEligibleAtMs !== 'number' ||
    !Number.isFinite(state.nextEligibleAtMs)
  ) {
    return false;
  }

  return safeNow >= state.nextEligibleAtMs;
}

/**
 * Begins a new 3-stage tangible crisis in the `forewarning` phase (3 minutes),
 * records its timestamp in `crisisTimestamps24h`, updates `recentCrisisIds` (last 4),
 * and schedules `nextEligibleAtMs` (4h to 5.5h ahead).
 */
export function startCrisisForewarning(
  state: CrisisPacingPersistedState,
  crisisEvent: CrisisEvent,
  nowMs: number,
): CrisisPacingPersistedState {
  const safeNow = sanitizeNowMs(nowMs, Date.now());
  const safeState = sanitizeCrisisPacingState(state, safeNow);
  const pruned = pruneOldCrisisTimestamps(safeState.crisisTimestamps24h, safeNow);
  const updatedTimestamps = [...pruned, safeNow].slice(-MAX_CRISES_PER_24H);

  const templateKey =
    typeof crisisEvent.decisionTemplateId === 'string' &&
    crisisEvent.decisionTemplateId.trim().length > 0
      ? crisisEvent.decisionTemplateId.trim()
      : crisisEvent.id;

  const filteredRecent = safeState.recentCrisisIds.filter((id) => id !== templateKey);
  const updatedRecent = [...filteredRecent, templateKey].slice(-MAX_RECENT_CRISIS_IDS);

  const cooldownMs = computeDeterministicCrisisCooldownMs(
    updatedTimestamps.length,
    `${crisisEvent.id}_${safeNow}`,
  );

  const activeCrisis: ActiveTangibleCrisis = {
    id: crisisEvent.id,
    crisisEvent,
    phase: 'forewarning',
    startedAtMs: safeNow,
    phaseEndsAtMs: safeNow + FOREWARNING_DURATION_MS,
    mitigationProgress: 0,
    severityMultiplier: 1.0,
    economyImpact: { ...NEUTRAL_CRISIS_ECONOMY_IMPACT },
    mitigationHintFa: resolveMitigationHintFa(crisisEvent),
  };

  return {
    schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
    crisisTimestamps24h: updatedTimestamps,
    nextEligibleAtMs: safeNow + cooldownMs,
    activeCrisis,
    recentCrisisIds: updatedRecent,
  };
}

/**
 * Advances the active crisis lifecycle deterministically across real elapsed time:
 * - `forewarning` -> `active` when forewarning timer completes
 * - `active` -> `resolved` when active timer completes (controlled outcome without soft-lock)
 * - Handles offline/background jumps smoothly across both phases in one call.
 */
export function advanceCrisisLifecycle(
  state: CrisisPacingPersistedState,
  nowMs: number,
): CrisisPacingPersistedState {
  if (!state || typeof state !== 'object') {
    return createInitialCrisisPacingState(nowMs);
  }
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs) || nowMs < 0) {
    return state;
  }

  const safeNow = Math.floor(nowMs);
  const prunedTimestamps = pruneOldCrisisTimestamps(state.crisisTimestamps24h, safeNow);
  const active = state.activeCrisis;

  if (!active) {
    if (prunedTimestamps.length !== (state.crisisTimestamps24h?.length ?? 0)) {
      return {
        ...state,
        schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
        crisisTimestamps24h: prunedTimestamps,
      };
    }
    return state;
  }

  if (active.phase === 'resolved') {
    return state;
  }

  const safeSeverity = clamp(active.severityMultiplier, 0.4, 1.0, 1.0);
  const safeProgress = Math.round(clamp(active.mitigationProgress, 0, 100, 0));

  if (safeProgress >= 100) {
    return {
      ...state,
      schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
      crisisTimestamps24h: prunedTimestamps,
      activeCrisis: {
        ...active,
        phase: 'resolved',
        mitigationProgress: 100,
        economyImpact: { ...NEUTRAL_CRISIS_ECONOMY_IMPACT },
        resolutionOutcome: 'mitigated_early',
      },
    };
  }

  if (active.phase === 'forewarning') {
    if (safeNow < active.phaseEndsAtMs) {
      if (prunedTimestamps.length !== (state.crisisTimestamps24h?.length ?? 0)) {
        return {
          ...state,
          schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
          crisisTimestamps24h: prunedTimestamps,
        };
      }
      return state;
    }

    const activeStartMs = sanitizeNowMs(active.phaseEndsAtMs, active.startedAtMs + FOREWARNING_DURATION_MS);
    const activeEndsAtMs = activeStartMs + ACTIVE_CRISIS_DURATION_MS;

    if (safeNow >= activeEndsAtMs) {
      return {
        ...state,
        schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
        crisisTimestamps24h: prunedTimestamps,
        activeCrisis: {
          ...active,
          phase: 'resolved',
          phaseEndsAtMs: activeEndsAtMs,
          economyImpact: { ...NEUTRAL_CRISIS_ECONOMY_IMPACT },
          resolutionOutcome: 'controlled_timeout',
        },
      };
    }

    return {
      ...state,
      schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
      crisisTimestamps24h: prunedTimestamps,
      activeCrisis: {
        ...active,
        phase: 'active',
        phaseEndsAtMs: activeEndsAtMs,
        economyImpact: computeActiveCrisisEconomyImpact(
          safeSeverity,
          active.crisisEvent.decisionTemplateId,
        ),
      },
    };
  }

  // active.phase === 'active'
  if (safeNow >= active.phaseEndsAtMs) {
    return {
      ...state,
      schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
      crisisTimestamps24h: prunedTimestamps,
      activeCrisis: {
        ...active,
        phase: 'resolved',
        economyImpact: { ...NEUTRAL_CRISIS_ECONOMY_IMPACT },
        resolutionOutcome: safeProgress >= 100 ? 'mitigated_early' : 'controlled_timeout',
      },
    };
  }

  return state;
}

/**
 * Applies the player's chosen response strategy inside `CrisisModal` to the ongoing crisis.
 * Adds partial mitigation progress and reduces live damage severity rather than making the
 * crisis vanish in a single click. Idempotent once a strategy has already been locked in.
 */
export function selectCrisisStrategy(
  state: CrisisPacingPersistedState,
  choiceId: string,
  progressBoost: number,
  severityMultiplier: number,
): CrisisPacingPersistedState {
  if (!state || !state.activeCrisis || state.activeCrisis.phase === 'resolved') {
    return state;
  }

  const active = state.activeCrisis;
  if (active.chosenStrategyId) {
    return state;
  }

  const safeChoiceId =
    typeof choiceId === 'string' && choiceId.trim().length > 0
      ? choiceId.trim()
      : 'right';
  const safeBoost = clamp(progressBoost, 0, 100, 0);
  const safeSeverity = Number(
    clamp(severityMultiplier, 0.4, 1.0, active.severityMultiplier).toFixed(3),
  );
  const nextProgress = Math.round(
    clamp(active.mitigationProgress + safeBoost, 0, 100, active.mitigationProgress),
  );

  if (nextProgress >= 100) {
    return {
      ...state,
      schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
      activeCrisis: {
        ...active,
        chosenStrategyId: safeChoiceId,
        severityMultiplier: safeSeverity,
        mitigationProgress: 100,
        phase: 'resolved',
        economyImpact: { ...NEUTRAL_CRISIS_ECONOMY_IMPACT },
        resolutionOutcome: 'mitigated_early',
      },
    };
  }

  const nextEconomyImpact =
    active.phase === 'active'
      ? computeActiveCrisisEconomyImpact(
          safeSeverity,
          active.crisisEvent.decisionTemplateId,
        )
      : { ...NEUTRAL_CRISIS_ECONOMY_IMPACT };

  return {
    ...state,
    schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
    activeCrisis: {
      ...active,
      chosenStrategyId: safeChoiceId,
      severityMultiplier: safeSeverity,
      mitigationProgress: nextProgress,
      economyImpact: nextEconomyImpact,
    },
  };
}

/**
 * Advances the active crisis mitigation bar when the player performs real in-game actions:
 * constructing buildings, injecting emergency resources, enacting council decrees, or
 * building Shushtar/monuments. Reaching 100% immediately resolves the crisis with victory.
 */
export function contributeCrisisMitigationAction(
  state: CrisisPacingPersistedState,
  actionKind: CrisisMitigationActionKind,
  amount?: number,
): CrisisPacingPersistedState {
  if (!state || !state.activeCrisis || state.activeCrisis.phase === 'resolved') {
    return state;
  }

  const active = state.activeCrisis;
  const defaultAmount = DEFAULT_ACTION_MITIGATION_AMOUNTS[actionKind] ?? 15;
  const safeAmount =
    amount === undefined
      ? defaultAmount
      : clamp(amount, 0, 100, 0);

  if (safeAmount <= 0) {
    return state;
  }

  const nextProgress = Math.round(
    clamp(active.mitigationProgress + safeAmount, 0, 100, active.mitigationProgress),
  );

  if (nextProgress >= 100) {
    return {
      ...state,
      schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
      activeCrisis: {
        ...active,
        mitigationProgress: 100,
        phase: 'resolved',
        economyImpact: { ...NEUTRAL_CRISIS_ECONOMY_IMPACT },
        resolutionOutcome: 'mitigated_early',
      },
    };
  }

  return {
    ...state,
    schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
    activeCrisis: {
      ...active,
      mitigationProgress: nextProgress,
    },
  };
}

/**
 * Returns live economy and morale modifiers for the current crisis state.
 * Neutral `{ 1, 1, 0 }` when no crisis is active or during the `forewarning` phase.
 */
export function getActiveCrisisEconomyModifiers(
  state: CrisisPacingPersistedState | null | undefined,
): CrisisEconomyImpact {
  if (!state || !state.activeCrisis || state.activeCrisis.phase !== 'active') {
    return { ...NEUTRAL_CRISIS_ECONOMY_IMPACT };
  }
  return sanitizeEconomyImpact(state.activeCrisis.economyImpact, state.activeCrisis.phase);
}

/**
 * Computes deterministic strategy impact preview for `leftChoice` / `rightChoice`
 * in `CrisisModal` so players see exact progress boost and damage mitigation.
 */
export function computeCrisisChoiceStrategyPreview(
  crisisEvent: CrisisEvent,
  side: 'left' | 'right',
  resources: Partial<PlanetResources>,
): CrisisStrategyPreview {
  const choice: CrisisChoice =
    side === 'right' ? crisisEvent.rightChoice : crisisEvent.leftChoice;
  const req = choice.requireResource;
  const currentReqVal = req ? safeFinite(resources[req.key], 0) : 0;
  const meetsRequirement = req ? currentReqVal >= req.min : true;

  const progressBoost =
    side === 'right'
      ? meetsRequirement
        ? 40
        : 25
      : meetsRequirement
        ? 35
        : 20;

  const severityMultiplier =
    side === 'right'
      ? meetsRequirement
        ? 0.45
        : 0.65
      : meetsRequirement
        ? 0.55
        : 0.8;

  const rawEnergyDrain = Math.max(0, -(choice.effects.energy ?? 0));
  const energyCost = Math.min(35, Math.round(rawEnergyDrain * 0.5));
  const goldCost = side === 'right' ? 35 : 15;

  return {
    choiceId: side,
    progressBoost,
    severityMultiplier,
    meetsRequirement,
    energyCost,
    goldCost,
  };
}

/**
 * Computes controlled resolution summary and resilience rewards when a crisis completes.
 */
export function evaluateCrisisResolutionOutcome(
  crisis: ActiveTangibleCrisis,
): CrisisResolutionSummary {
  const progress = Math.round(clamp(crisis.mitigationProgress, 0, 100, 0));
  const isEarlyVictory =
    crisis.resolutionOutcome === 'mitigated_early' || progress >= 100;

  if (isEarlyVictory) {
    return {
      outcome: 'mitigated_early',
      stabilityDelta: 6,
      resilienceGoldReward: 180,
      resilienceEnergyReward: 65,
      resilienceXpReward: 95,
      summaryFa: `بحران «${crisis.crisisEvent.title}» پیش از اوج‌گیری به‌طور کامل مهار شد! شهر پاداش تاب‌آوری دریافت کرد.`,
    };
  }

  const mitigatedRatio = progress / 100;
  const rawPenalty = Math.round(8 * (1 - mitigatedRatio * 0.65) * clamp(crisis.severityMultiplier, 0.4, 1, 1));
  const stabilityDelta = -Math.max(2, Math.min(8, rawPenalty));
  const resilienceGoldReward = progress >= 50 ? 60 : 20;

  return {
    outcome: 'controlled_timeout',
    stabilityDelta,
    resilienceGoldReward,
    resilienceEnergyReward: 0,
    resilienceXpReward: 35,
    summaryFa: `موج بحران «${crisis.crisisEvent.title}» با مهار ${progress.toLocaleString('fa-IR')}٪ و تلفات کنترل‌شده به پایان رسید.`,
  };
}

/**
 * Formats remaining milliseconds as `MM:SS` in Persian/Latin digits safely without NaN.
 */
export function formatCrisisRemainingMmSs(
  phaseEndsAtMs: number,
  nowMs: number,
): string {
  if (
    typeof phaseEndsAtMs !== 'number' ||
    !Number.isFinite(phaseEndsAtMs) ||
    typeof nowMs !== 'number' ||
    !Number.isFinite(nowMs)
  ) {
    return '۰۰:۰۰';
  }
  const remainingSec = Math.max(0, Math.ceil((phaseEndsAtMs - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return `${mm}:${ss}`.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)] ?? d);
}

/**
 * Clears a `resolved` crisis from the active slot after the game has applied rewards/logs,
 * preserving the 24-hour pacing history, cooldown timestamp, and anti-repeat memory.
 */
export function clearResolvedCrisisSlot(
  state: CrisisPacingPersistedState,
): CrisisPacingPersistedState {
  return {
    ...state,
    schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
    activeCrisis: null,
  };
}

/**
 * SSR-safe reader for locally persisted real-time crisis pacing state (`schemaVersion: 2`).
 */
export function loadCrisisPacingState(
  saveId: string,
  nowMs: number = Date.now(),
): CrisisPacingPersistedState {
  const safeNow = sanitizeNowMs(nowMs, Date.now());
  if (typeof saveId !== 'string' || saveId.trim().length === 0) {
    return createInitialCrisisPacingState(safeNow);
  }
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createInitialCrisisPacingState(safeNow);
    }
    const primaryKey = `${STORAGE_KEY_PREFIX}${saveId.trim()}`;
    const backupKey = `${primaryKey}_backup`;
    const loaded = loadResilientSaveWithFallback<CrisisPacingPersistedState>(
      window.localStorage,
      primaryKey,
      backupKey,
    );
    if (!loaded.payload) {
      return createInitialCrisisPacingState(safeNow);
    }
    return sanitizeCrisisPacingState(loaded.payload, safeNow);
  } catch {
    return createInitialCrisisPacingState(safeNow);
  }
}

/**
 * SSR-safe writer for locally persisted real-time crisis pacing state (`schemaVersion: 2`)
 * with automatic pre-mutation backup rotation.
 */
export function saveCrisisPacingState(
  saveId: string,
  state: CrisisPacingPersistedState,
): void {
  if (typeof saveId !== 'string' || saveId.trim().length === 0) {
    return;
  }
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const clean = sanitizeCrisisPacingState(state, Date.now());
    const primaryKey = `${STORAGE_KEY_PREFIX}${saveId.trim()}`;
    const backupKey = `${primaryKey}_backup`;
    writeResilientSaveWithBackup(
      window.localStorage,
      primaryKey,
      backupKey,
      {
        ...clean,
        schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
      },
      {
        reason: 'real_time_crisis_pacing',
        createPreMutationBackup: true,
      },
    );
  } catch {
    // Non-fatal in private browsing / restricted storage WebViews
  }
}

export function hasPersistedCrisisPacingState(saveId: string): boolean {
  if (typeof saveId !== 'string' || saveId.trim().length === 0) {
    return false;
  }
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    const primaryKey = `${STORAGE_KEY_PREFIX}${saveId.trim()}`;
    const backupKey = `${primaryKey}_backup`;
    return (
      window.localStorage.getItem(primaryKey) !== null ||
      window.localStorage.getItem(backupKey) !== null
    );
  } catch {
    return false;
  }
}

/**
 * Pure additive hook connecting the 6-cycle civilization engine (Lv.3+)
 * to the real-time crisis lifecycle without altering existing pacing rules.
 * When a crisis pressure threshold is met, returns the weakest cycle's linked
 * crisis templateId so the next crisis event reflects city deficits causally.
 */
export function resolveCausalCrisisPriority(
  mainHouseLevel: number,
  crisisPressurePct: number,
  recommendedTemplateId: string | null | undefined,
): string | null {
  const safeLevel = Number.isFinite(mainHouseLevel) ? Math.floor(mainHouseLevel) : 1;
  const safePressure = Number.isFinite(crisisPressurePct) ? crisisPressurePct : 0;
  if (safeLevel < 3 || safePressure < 35) return null;
  if (typeof recommendedTemplateId !== 'string') return null;
  if (!Object.prototype.hasOwnProperty.call(MITIGATION_HINTS_BY_TEMPLATE_FA, recommendedTemplateId)) {
    return null;
  }
  return recommendedTemplateId;
}



// ---------------------------------------------------------------------------
// Command Room Last-Breath Near-Miss Window (final 90s, 85%..99% -> 1.5x reward)
// ---------------------------------------------------------------------------

export const LAST_BREATH_WINDOW_MS = 90_000 as const;
export const LAST_BREATH_REWARD_MULTIPLIER = 1.5 as const;

export function isLastBreathNearMissWindow(
  activeCrisis: ActiveTangibleCrisis | null | undefined,
  nowMs: number,
): boolean {
  if (!activeCrisis || activeCrisis.phase !== 'active') return false;
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const remainingMs = activeCrisis.phaseEndsAtMs - safeNow;
  const progress = Math.round(clamp(activeCrisis.mitigationProgress, 0, 100, 0));
  return remainingMs > 0 && remainingMs <= LAST_BREATH_WINDOW_MS && progress >= 85 && progress < 100;
}

export function resolveCrisisResilienceRewardMultiplier(
  activeCrisis: ActiveTangibleCrisis | null | undefined,
  nowMs: number,
): number {
  if (!activeCrisis) return 1.0;
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const remainingMs = activeCrisis.phaseEndsAtMs - safeNow;
  if (
    activeCrisis.phase === 'resolved' &&
    activeCrisis.resolutionOutcome === 'mitigated_early' &&
    remainingMs > 0 &&
    remainingMs <= LAST_BREATH_WINDOW_MS
  ) {
    return LAST_BREATH_REWARD_MULTIPLIER;
  }
  return 1.0;
}
