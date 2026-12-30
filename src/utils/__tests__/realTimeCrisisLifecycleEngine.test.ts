/**
 * @file realTimeCrisisLifecycleEngine.test.ts
 * @description Unit tests for 24h real-time crisis pacing & 3-stage tangible crisis lifecycle.
 */

import { describe, it, expect, afterEach } from 'vitest';
import type { CrisisEvent } from '../../data/crisisDeck';
import {
  ACTIVE_CRISIS_DURATION_MS,
  CRISIS_24H_WINDOW_MS,
  CRISIS_PACING_SCHEMA_VERSION,
  FOREWARNING_DURATION_MS,
  MAX_CRISES_PER_24H,
  MAX_CRISIS_COOLDOWN_MS,
  MIN_CRISIS_COOLDOWN_MS,
  NEW_SESSION_GRACE_MS,
  advanceCrisisLifecycle,
  canTriggerNewRealTimeCrisis,
  clearResolvedCrisisSlot,
  computeCrisisChoiceStrategyPreview,
  contributeCrisisMitigationAction,
  createInitialCrisisPacingState,
  evaluateCrisisResolutionOutcome,
  formatCrisisRemainingMmSs,
  getActiveCrisisEconomyModifiers,
  hasPersistedCrisisPacingState,
  loadCrisisPacingState,
  pruneOldCrisisTimestamps,
  saveCrisisPacingState,
  sanitizeCrisisPacingState,
  selectCrisisStrategy,
  startCrisisForewarning,
} from '../realTimeCrisisLifecycleEngine';

function makeCrisisEvent(
  id: string,
  templateId: string = 'crisis_reactor',
): CrisisEvent {
  return {
    id,
    decisionTemplateId: templateId,
    title: 'نوسان هسته انرژی شهر',
    description: 'فشار شبکه انرژی بالا رفته و نیازمند مهار مهندسی است.',
    severityLabel: 'هشدار راهبردی',
    triggeredAtYear: 42,
    leftChoice: {
      label: 'توزیع جیره‌بندی موقت',
      strategyHint: 'کاهش مصرف محله‌ها با هزینه محدود',
      warningText: 'کاهش موقت رفاه',
      effects: { energy: -20, power: -10 },
      stabilityDelta: -3,
    },
    rightChoice: {
      label: 'تثبیت شبکه‌ای با ذخیره انرژی',
      strategyHint: 'پایدارسازی سریع شبکه با صرف منابع',
      warningText: 'نیازمند انرژی کافی',
      effects: { energy: -40, wisdom: 10 },
      stabilityDelta: 4,
      requireResource: {
        key: 'energy',
        min: 80,
        failPopulationLossPercent: 4,
        failLoseColony: false,
        failMessage: 'انرژی کافی نیست.',
      },
    },
  };
}

describe('RealTimeCrisisLifecycleEngine', () => {
  const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');

  afterEach(() => {
    if (originalWindowDescriptor) {
      Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    } else {
      // @ts-expect-error cleanup test mock window
      delete globalThis.window;
    }
  });

  it('enforces 15-minute new-session grace period and 4h–5.5h cooldown between crises', () => {
    const startMs = 1_700_000_000_000;
    const initial = createInitialCrisisPacingState(startMs);

    expect(initial.schemaVersion).toBe(CRISIS_PACING_SCHEMA_VERSION);
    expect(initial.nextEligibleAtMs).toBe(startMs + NEW_SESSION_GRACE_MS);

    // Blocked during first 15 minutes
    expect(canTriggerNewRealTimeCrisis(initial, startMs + 60_000, false)).toBe(false);
    expect(
      canTriggerNewRealTimeCrisis(initial, startMs + NEW_SESSION_GRACE_MS - 1, false),
    ).toBe(false);

    // Eligible right after 15m grace when not blocked
    const firstTriggerMs = startMs + NEW_SESSION_GRACE_MS;
    expect(canTriggerNewRealTimeCrisis(initial, firstTriggerMs, true)).toBe(false);
    expect(canTriggerNewRealTimeCrisis(initial, firstTriggerMs, false)).toBe(true);

    const stateAfterStart = startCrisisForewarning(
      initial,
      makeCrisisEvent('c1', 'crisis_reactor'),
      firstTriggerMs,
    );

    expect(stateAfterStart.crisisTimestamps24h).toEqual([firstTriggerMs]);
    expect(stateAfterStart.nextEligibleAtMs).toBeGreaterThanOrEqual(
      firstTriggerMs + MIN_CRISIS_COOLDOWN_MS,
    );
    expect(stateAfterStart.nextEligibleAtMs).toBeLessThanOrEqual(
      firstTriggerMs + MAX_CRISIS_COOLDOWN_MS,
    );

    // Resolve first crisis early so active slot clears, then verify 4h cooldown still blocks
    const resolvedFirst = contributeCrisisMitigationAction(
      stateAfterStart,
      'shushtar_or_monument',
      100,
    );
    const clearedFirst = clearResolvedCrisisSlot(resolvedFirst);
    expect(
      canTriggerNewRealTimeCrisis(
        clearedFirst,
        firstTriggerMs + MIN_CRISIS_COOLDOWN_MS - 1_000,
        false,
      ),
    ).toBe(false);
    expect(
      canTriggerNewRealTimeCrisis(
        clearedFirst,
        clearedFirst.nextEligibleAtMs,
        false,
      ),
    ).toBe(true);
  });

  it('caps crises at 5 within any rolling 24h window and re-enables after 24h expires', () => {
    const t0 = 1_700_000_000_000;
    const timestamps = [0, 1, 2, 3, 4].map((idx) => t0 + idx * MIN_CRISIS_COOLDOWN_MS);
    const state = {
      schemaVersion: CRISIS_PACING_SCHEMA_VERSION,
      crisisTimestamps24h: timestamps,
      nextEligibleAtMs: timestamps[4] + MIN_CRISIS_COOLDOWN_MS, // t0 + 20h
      activeCrisis: null,
      recentCrisisIds: ['crisis_reactor'],
    };

    expect(state.crisisTimestamps24h).toHaveLength(MAX_CRISES_PER_24H);

    // Even after 4h cooldown has elapsed (t0 + 20h30m < t0 + 24h), 5 crises in 24h blocks a 6th
    const afterCooldownBefore24h = state.nextEligibleAtMs + 30 * 60 * 1000;
    expect(canTriggerNewRealTimeCrisis(state, afterCooldownBefore24h, false)).toBe(false);
    expect(canTriggerNewRealTimeCrisis(state, t0 + CRISIS_24H_WINDOW_MS - 1, false)).toBe(false);

    // Once oldest crisis (t0) ages >= 24h, rolling slot frees up
    const after24hCheck = t0 + CRISIS_24H_WINDOW_MS;
    expect(pruneOldCrisisTimestamps(state.crisisTimestamps24h, after24hCheck)).toHaveLength(
      MAX_CRISES_PER_24H - 1,
    );
    expect(canTriggerNewRealTimeCrisis(state, after24hCheck, false)).toBe(true);
  });

  it('executes exact 3-stage lifecycle (forewarning -> active -> resolved) with neutral forewarning modifiers', () => {
    const baseMs = 1_700_100_000_000;
    const initial = createInitialCrisisPacingState(baseMs - NEW_SESSION_GRACE_MS);
    const forewarningState = startCrisisForewarning(
      initial,
      makeCrisisEvent('c_lifecycle', 'crisis_famine_collapse'),
      baseMs,
    );

    expect(forewarningState.activeCrisis?.phase).toBe('forewarning');
    expect(forewarningState.activeCrisis?.phaseEndsAtMs).toBe(
      baseMs + FOREWARNING_DURATION_MS,
    );

    // No economy penalty during forewarning
    expect(getActiveCrisisEconomyModifiers(forewarningState)).toEqual({
      energyRateMultiplier: 1,
      populationGrowthMultiplier: 1,
      moralePenalty: 0,
    });

    // Still forewarning 1ms before forewarning ends
    const stillForewarning = advanceCrisisLifecycle(
      forewarningState,
      baseMs + FOREWARNING_DURATION_MS - 1,
    );
    expect(stillForewarning.activeCrisis?.phase).toBe('forewarning');

    // Enters active phase with tangible economy & morale penalties
    const activeStartMs = baseMs + FOREWARNING_DURATION_MS;
    const activeState = advanceCrisisLifecycle(forewarningState, activeStartMs);
    expect(activeState.activeCrisis?.phase).toBe('active');
    expect(activeState.activeCrisis?.phaseEndsAtMs).toBe(
      activeStartMs + ACTIVE_CRISIS_DURATION_MS,
    );

    const activeMods = getActiveCrisisEconomyModifiers(activeState);
    expect(activeMods.energyRateMultiplier).toBeLessThan(1);
    expect(activeMods.populationGrowthMultiplier).toBeLessThan(1);
    expect(activeMods.moralePenalty).toBeGreaterThan(0);

    // Transitions to resolved when active phase finishes (controlled timeout, no soft-lock)
    const resolvedState = advanceCrisisLifecycle(
      activeState,
      activeStartMs + ACTIVE_CRISIS_DURATION_MS,
    );
    expect(resolvedState.activeCrisis?.phase).toBe('resolved');
    expect(resolvedState.activeCrisis?.resolutionOutcome).toBe('controlled_timeout');
    expect(getActiveCrisisEconomyModifiers(resolvedState)).toEqual({
      energyRateMultiplier: 1,
      populationGrowthMultiplier: 1,
      moralePenalty: 0,
    });

    // Also supports direct offline catch-up from forewarning past both deadlines
    const offlineResolved = advanceCrisisLifecycle(
      forewarningState,
      activeStartMs + ACTIVE_CRISIS_DURATION_MS + 5_000,
    );
    expect(offlineResolved.activeCrisis?.phase).toBe('resolved');
    expect(offlineResolved.activeCrisis?.resolutionOutcome).toBe('controlled_timeout');
  });

  it('reduces live damage with selectCrisisStrategy and resolves early at 100% via real player actions', () => {
    const baseMs = 1_700_200_000_000;
    const initial = createInitialCrisisPacingState(baseMs - NEW_SESSION_GRACE_MS);
    const event = makeCrisisEvent('c_strategy', 'crisis_reactor');
    const forewarning = startCrisisForewarning(initial, event, baseMs);
    const active = advanceCrisisLifecycle(forewarning, baseMs + FOREWARNING_DURATION_MS);

    const beforeMods = getActiveCrisisEconomyModifiers(active);
    const preview = computeCrisisChoiceStrategyPreview(event, 'right', { energy: 120 });
    expect(preview.meetsRequirement).toBe(true);
    expect(preview.progressBoost).toBe(40);
    expect(preview.severityMultiplier).toBe(0.45);

    // Strategy partially fills mitigation bar & cuts severity without vanishing in 1 click
    const withStrategy = selectCrisisStrategy(
      active,
      'right',
      preview.progressBoost,
      preview.severityMultiplier,
    );
    expect(withStrategy.activeCrisis?.phase).toBe('active');
    expect(withStrategy.activeCrisis?.chosenStrategyId).toBe('right');
    expect(withStrategy.activeCrisis?.mitigationProgress).toBe(40);
    expect(withStrategy.activeCrisis?.severityMultiplier).toBe(0.45);

    const afterMods = getActiveCrisisEconomyModifiers(withStrategy);
    expect(afterMods.energyRateMultiplier).toBeGreaterThan(beforeMods.energyRateMultiplier);
    expect(afterMods.moralePenalty).toBeLessThan(beforeMods.moralePenalty);

    // Selecting a second strategy in the same crisis is idempotent
    expect(selectCrisisStrategy(withStrategy, 'left', 30, 0.8)).toBe(withStrategy);

    // Real player actions push mitigation bar from 40% -> 100%
    const afterBuild = contributeCrisisMitigationAction(withStrategy, 'build'); // +25 -> 65%
    expect(afterBuild.activeCrisis?.mitigationProgress).toBe(65);
    expect(afterBuild.activeCrisis?.phase).toBe('active');

    const afterMonument = contributeCrisisMitigationAction(
      afterBuild,
      'shushtar_or_monument',
    ); // +35 -> 100%
    expect(afterMonument.activeCrisis?.mitigationProgress).toBe(100);
    expect(afterMonument.activeCrisis?.phase).toBe('resolved');
    expect(afterMonument.activeCrisis?.resolutionOutcome).toBe('mitigated_early');

    const rewardSummary = evaluateCrisisResolutionOutcome(afterMonument.activeCrisis!);
    expect(rewardSummary.outcome).toBe('mitigated_early');
    expect(rewardSummary.stabilityDelta).toBeGreaterThan(0);
    expect(rewardSummary.resilienceGoldReward).toBeGreaterThan(0);
    expect(rewardSummary.resilienceEnergyReward).toBeGreaterThan(0);
  });

  it('guards against NaN, Infinity, negative numbers, and maintains recentCrisisIds anti-repeat window of 4', () => {
    const baseMs = 1_700_300_000_000;
    const pruned = pruneOldCrisisTimestamps(
      [Number.NaN, -500, Infinity, baseMs - CRISIS_24H_WINDOW_MS, baseMs - 10_000],
      baseMs,
    );
    expect(pruned).toEqual([baseMs - 10_000]);
    expect(pruneOldCrisisTimestamps([baseMs], Number.NaN)).toEqual([]);

    const sanitized = sanitizeCrisisPacingState(
      {
        crisisTimestamps24h: [Number.NaN, baseMs - 5000],
        nextEligibleAtMs: Number.NaN,
        recentCrisisIds: ['a', '', 123, 'b', 'c', 'd', 'e'],
        activeCrisis: {
          id: 'bad',
          crisisEvent: makeCrisisEvent('bad'),
          phase: 'active',
          startedAtMs: Number.NaN,
          phaseEndsAtMs: Number.NaN,
          mitigationProgress: Number.NaN,
          severityMultiplier: Number.POSITIVE_INFINITY,
          economyImpact: {
            energyRateMultiplier: Number.NaN,
            populationGrowthMultiplier: -5,
            moralePenalty: Number.NaN,
          },
        },
      },
      baseMs,
    );

    expect(sanitized.schemaVersion).toBe(CRISIS_PACING_SCHEMA_VERSION);
    expect(sanitized.nextEligibleAtMs).toBe(baseMs + NEW_SESSION_GRACE_MS);
    expect(sanitized.recentCrisisIds).toEqual(['b', 'c', 'd', 'e']);
    expect(sanitized.activeCrisis?.mitigationProgress).toBe(0);
    expect(sanitized.activeCrisis?.severityMultiplier).toBe(1);
    expect(sanitized.activeCrisis?.economyImpact).toEqual({
      energyRateMultiplier: 1,
      populationGrowthMultiplier: 0.4,
      moralePenalty: 0,
    });

    expect(canTriggerNewRealTimeCrisis(sanitized, Number.NaN, false)).toBe(false);
    expect(advanceCrisisLifecycle(sanitized, Number.NaN)).toBe(sanitized);
    expect(
      contributeCrisisMitigationAction(sanitized, 'resource_inject', Number.NaN),
    ).toBe(sanitized);
    expect(formatCrisisRemainingMmSs(Number.NaN, baseMs)).toBe('۰۰:۰۰');
    expect(formatCrisisRemainingMmSs(baseMs + 125_000, baseMs)).toBe('۰۲:۰۵');
  });

  it('persists and restores CrisisPacingPersistedState safely with schemaVersion: 2', () => {
    const store = new Map<string, string>();
    const fakeLocalStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { localStorage: fakeLocalStorage },
    });

    const saveId = 'save_schema2_test';
    const nowMs = Date.now();
    expect(hasPersistedCrisisPacingState(saveId)).toBe(false);

    const initial = createInitialCrisisPacingState(nowMs - NEW_SESSION_GRACE_MS);
    const active = advanceCrisisLifecycle(
      startCrisisForewarning(initial, makeCrisisEvent('c_persist', 'crisis_uprising'), nowMs - FOREWARNING_DURATION_MS),
      nowMs,
    );
    const updated = contributeCrisisMitigationAction(active, 'policy_decree', 22);

    saveCrisisPacingState(saveId, updated);
    expect(hasPersistedCrisisPacingState(saveId)).toBe(true);

    const restored = loadCrisisPacingState(saveId, nowMs + 1_000);
    expect(restored.schemaVersion).toBe(2);
    expect(restored.activeCrisis?.id).toBe('c_persist');
    expect(restored.activeCrisis?.phase).toBe('active');
    expect(restored.activeCrisis?.mitigationProgress).toBe(22);
    expect(restored.recentCrisisIds).toEqual(['crisis_uprising']);
    expect(restored.crisisTimestamps24h).toHaveLength(1);
  });

  it('keeps Lv.1 and Lv.2 completely calm and active crisis multipliers >= 0.72', () => {
    const startMs = 1_700_400_000_000;
    const initial = createInitialCrisisPacingState(startMs);
    const eligibleMs = startMs + NEW_SESSION_GRACE_MS;

    // Blocked for Lv.1, Lv.2, and non-finite levels
    expect(canTriggerNewRealTimeCrisis(initial, eligibleMs, false, 1)).toBe(false);
    expect(canTriggerNewRealTimeCrisis(initial, eligibleMs, false, 2)).toBe(false);
    expect(canTriggerNewRealTimeCrisis(initial, eligibleMs, false, Number.NaN)).toBe(false);
    expect(canTriggerNewRealTimeCrisis(initial, eligibleMs, false, 3)).toBe(true);

    const active = advanceCrisisLifecycle(
      startCrisisForewarning(initial, makeCrisisEvent('c_soft', 'crisis_famine_collapse'), eligibleMs),
      eligibleMs + FOREWARNING_DURATION_MS,
    );
    const mods = getActiveCrisisEconomyModifiers(active);
    expect(mods.energyRateMultiplier).toBeGreaterThanOrEqual(0.72);
    expect(mods.populationGrowthMultiplier).toBeGreaterThanOrEqual(0.72);
    expect(mods.moralePenalty).toBeLessThanOrEqual(12);
  });
});
