import { describe, expect, it } from 'vitest';
import { computeSmartOracleRecommendations } from '../aiOracleGuideEngine';
import { computePlanetaryStrategyForecast } from '../planetaryStrategyForecastEngine';
import {
  FACTION_MEMORY_LINES_FA,
  FACTION_NARRATIVE_MEMORY_CAPACITY,
  FACTION_NARRATIVE_MEMORY_KINDS,
  STORYTELLER_DEFAULT_RECOVERY_SEC,
  STORYTELLER_MAX_CRISES_24H,
  STORYTELLER_PEAK_MAX_SEC,
  STORYTELLER_PHASE_LABELS_FA,
  STORYTELLER_PHASE_LINES_FA,
  computeFactionNarrativeBiasInto,
  createFactionNarrativeBiasOut,
  createStorytellerPulseSummaryOut,
  createStorytellerRuntimeBuffer,
  recordFactionNarrativeMemoryInPlace,
  resolveStorytellerInsightFa,
  stepEmergentStorytellerInPlace,
  summarizeStorytellerPulseInto,
  type StorytellerPacingPhase,
} from '../takvinAi/emergentStorytellerEngine';

const ASCII_REGEX = /[A-Za-z]/;

describe('emergentStorytellerEngine (TakvinGenesisAI v1.2)', () => {
  it('completes full 4-phase pacing cycle with mandatory low-throttle recovery_boon breather after peak', () => {
    const buffer = createStorytellerRuntimeBuffer();
    const seenPhases: StorytellerPacingPhase[] = [buffer.pacingPhase];

    const recordPhase = () => {
      if (seenPhases[seenPhases.length - 1] !== buffer.pacingPhase) {
        seenPhases.push(buffer.pacingPhase);
      }
    };

    const highStressInput = {
      mainHouseLevel: 3,
      economyHealth: 0.55,
      security: 0.2,
      happiness: 0.3,
      warCount: 3,
      alliedCount: 0,
      tradeCount: 0,
      climateStress: 0.85,
      nesyanPresence: 0.72,
      crisesInLast24h: 1,
      activeCrisis: false,
    };

    // 1. Escalate calm_foundation -> rising_tension -> dramatic_peak
    for (let i = 0; i < 6; i += 1) {
      stepEmergentStorytellerInPlace(buffer, highStressInput, 2.0);
      recordPhase();
    }
    expect(buffer.pacingPhase).toBe('dramatic_peak');
    expect(buffer.crisisThrottleMultiplier).toBe(1.0);

    // 2. Peak expires after STORYTELLER_PEAK_MAX_SEC -> mandatory recovery_boon
    const peakExitSteps = Math.ceil(STORYTELLER_PEAK_MAX_SEC / 2.0) + 1;
    for (let i = 0; i < peakExitSteps; i += 1) {
      stepEmergentStorytellerInPlace(buffer, highStressInput, 2.0);
      recordPhase();
    }
    expect(buffer.pacingPhase).toBe('recovery_boon');
    expect(buffer.peaksSurvivedCount).toBe(1);
    expect(buffer.crisisThrottleMultiplier).toBeLessThanOrEqual(0.2);
    expect(buffer.boonOpportunityWeight).toBeGreaterThanOrEqual(0.85);
    expect(buffer.recoveryRemainingSec).toBeGreaterThan(0);

    // 3. Even under sustained extreme stress/activeCrisis, mandatory breather CANNOT be skipped early
    stepEmergentStorytellerInPlace(buffer, { ...highStressInput, activeCrisis: true }, 4.0);
    expect(buffer.pacingPhase).toBe('recovery_boon');
    expect(buffer.crisisThrottleMultiplier).toBeLessThanOrEqual(0.2);

    // 4. After recovery window elapses -> returns cleanly to calm_foundation
    const calmSteps = Math.ceil(STORYTELLER_DEFAULT_RECOVERY_SEC / 3.0) + 1;
    for (let i = 0; i < calmSteps; i += 1) {
      stepEmergentStorytellerInPlace(
        buffer,
        {
          mainHouseLevel: 3,
          economyHealth: 0.85,
          security: 0.9,
          happiness: 0.9,
          warCount: 0,
          alliedCount: 4,
          tradeCount: 5,
          climateStress: 0.05,
          nesyanPresence: 0.05,
          crisesInLast24h: 1,
          activeCrisis: false,
        },
        3.0,
      );
      recordPhase();
    }
    expect(buffer.pacingPhase).toBe('calm_foundation');
    expect(seenPhases).toEqual([
      'calm_foundation',
      'rising_tension',
      'dramatic_peak',
      'recovery_boon',
      'calm_foundation',
    ]);
  });

  it('respects maxCrisesIn24h <= 4 and soft-lock economy floor (< 0.25) when blocking dramatic peaks', () => {
    const capBuffer = createStorytellerRuntimeBuffer();
    for (let i = 0; i < 12; i += 1) {
      stepEmergentStorytellerInPlace(
        capBuffer,
        {
          mainHouseLevel: 4,
          economyHealth: 0.65,
          security: 0.1,
          happiness: 0.2,
          warCount: 4,
          climateStress: 0.9,
          nesyanPresence: 0.9,
          crisesInLast24h: STORYTELLER_MAX_CRISES_24H,
          activeCrisis: true,
        },
        2.0,
      );
      expect(capBuffer.pacingPhase).not.toBe('dramatic_peak');
      expect(capBuffer.crisisThrottleMultiplier).toBe(0);
    }

    const softLockBuffer = createStorytellerRuntimeBuffer();
    for (let i = 0; i < 12; i += 1) {
      stepEmergentStorytellerInPlace(
        softLockBuffer,
        {
          mainHouseLevel: 4,
          economyHealth: 0.14,
          security: 0.1,
          happiness: 0.1,
          warCount: 4,
          climateStress: 0.95,
          nesyanPresence: 0.95,
          crisesInLast24h: 0,
          activeCrisis: true,
        },
        2.0,
      );
      expect(softLockBuffer.pacingPhase).not.toBe('dramatic_peak');
      expect(softLockBuffer.crisisThrottleMultiplier).toBe(0);
    }
  });

  it('hard-locks calm_foundation at Lv.1 even under extreme tension signals and surfaces insight only at Lv.2+', () => {
    const buffer = createStorytellerRuntimeBuffer();
    const pulse = createStorytellerPulseSummaryOut();

    recordFactionNarrativeMemoryInPlace(buffer, {
      kind: 'treaty_signed',
      factionId: 'faction_pars',
      intensity: 0.9,
      tick: 10,
    });

    for (let i = 0; i < 20; i += 1) {
      stepEmergentStorytellerInPlace(
        buffer,
        {
          mainHouseLevel: 1,
          economyHealth: 0.5,
          security: 0.0,
          happiness: 0.0,
          warCount: 10,
          climateStress: 1.0,
          nesyanPresence: 1.0,
          crisesInLast24h: 0,
          activeCrisis: true,
          tick: 10 + i,
        },
        3.0,
      );
      expect(buffer.pacingPhase).toBe('calm_foundation');
      expect(buffer.lv1Locked).toBe(true);
      expect(buffer.crisisThrottleMultiplier).toBe(0);
      expect(buffer.tensionScore).toBeLessThanOrEqual(20);
    }

    summarizeStorytellerPulseInto(buffer, pulse);
    expect(resolveStorytellerInsightFa(pulse, 1)).toBeNull();

    // Forecast & Oracle remain silent at Lv.1
    const lv1Forecast = computePlanetaryStrategyForecast({
      mainHouseLevel: 1,
      storytellerPulse: pulse,
    });
    expect(lv1Forecast.storytellerInsightFa).toBeNull();

    const lv1Oracle = computeSmartOracleRecommendations({
      mainHouseLevel: 1,
      storytellerPulse: pulse,
    });
    const lv1Ids = [lv1Oracle.primaryUrgent.id, ...lv1Oracle.nextSuggestions.map((s) => s.id)];
    expect(lv1Ids).not.toContain('rec_storyteller_pulse');

    // Unlock Lv.2 -> recovery_boon insight flows purely in Persian into Forecast & Oracle
    const lv2Buffer = createStorytellerRuntimeBuffer();
    recordFactionNarrativeMemoryInPlace(lv2Buffer, {
      kind: 'crisis_survived',
      factionId: 'faction_pars',
      intensity: 0.85,
      tick: 1,
    });
    // Drive Lv.2 into rising_tension -> dramatic_peak -> recovery_boon
    const stressLv2 = {
      mainHouseLevel: 2,
      economyHealth: 0.55,
      security: 0.1,
      happiness: 0.2,
      warCount: 4,
      climateStress: 0.9,
      crisesInLast24h: 0,
      activeCrisis: true,
    };
    stepEmergentStorytellerInPlace(lv2Buffer, stressLv2, 2.0);
    stepEmergentStorytellerInPlace(lv2Buffer, stressLv2, 2.0);
    stepEmergentStorytellerInPlace(lv2Buffer, { ...stressLv2, activeCrisis: false }, STORYTELLER_PEAK_MAX_SEC);
    expect(lv2Buffer.pacingPhase).toBe('recovery_boon');

    const lv2Pulse = createStorytellerPulseSummaryOut();
    summarizeStorytellerPulseInto(lv2Buffer, lv2Pulse);
    expect(lv2Pulse.lv1Locked).toBe(false);

    const lv2Forecast = computePlanetaryStrategyForecast({
      mainHouseLevel: 2,
      storytellerPulse: lv2Pulse,
    });
    expect(lv2Forecast.storytellerInsightFa).toBeTruthy();
    expect(lv2Forecast.storytellerInsightFa).toContain('بازسازی');
    expect(lv2Forecast.storytellerInsightFa).toContain('همیاری در عبور از بحران');
    expect(lv2Forecast.storytellerInsightFa).not.toMatch(ASCII_REGEX);

    const lv2Oracle = computeSmartOracleRecommendations({
      mainHouseLevel: 2,
      farmCount: 1,
      bakeryCount: 1,
      blacksmithCount: 1,
      marketCount: 1,
      storytellerPulse: lv2Pulse,
    });
    const rec = [lv2Oracle.primaryUrgent, ...lv2Oracle.nextSuggestions].find(
      (s) => s.id === 'rec_storyteller_pulse',
    );
    expect(rec).toBeDefined();
    expect(rec?.whyNowFa).toBe(lv2Forecast.storytellerInsightFa);
    expect(rec?.titleFa).not.toMatch(ASCII_REGEX);
    expect(rec?.benefitFa).not.toMatch(ASCII_REGEX);
  });

  it('enforces fixed 16-slot ring buffer overflow, trust/grudge bias computation, and soft memory decay', () => {
    const buffer = createStorytellerRuntimeBuffer();
    const pool = buffer.memoryPool;
    const kindArrRef = pool.kindCodes;
    const idArrRef = pool.factionIds;
    const intensityArrRef = pool.intensities;
    const tickArrRef = pool.ticks;
    const decayArrRef = pool.decayedWeights;

    // Insert 28 events (> 16 capacity) to test wrap-around overwrite without growth
    for (let i = 0; i < 28; i += 1) {
      const kind = FACTION_NARRATIVE_MEMORY_KINDS[i % FACTION_NARRATIVE_MEMORY_KINDS.length];
      recordFactionNarrativeMemoryInPlace(buffer, {
        kind,
        factionId: i % 2 === 0 ? 'faction_alpha' : 'faction_beta',
        intensity: 0.75,
        tick: i + 1,
      });
    }

    expect(pool.count).toBe(FACTION_NARRATIVE_MEMORY_CAPACITY);
    expect(pool.totalRecorded).toBe(28);
    expect(pool.writeCursor).toBe(28 % FACTION_NARRATIVE_MEMORY_CAPACITY);
    expect(pool.kindCodes).toBe(kindArrRef);
    expect(pool.factionIds).toBe(idArrRef);
    expect(pool.factionIds.length).toBe(FACTION_NARRATIVE_MEMORY_CAPACITY);
    expect(pool.intensities).toBe(intensityArrRef);
    expect(pool.ticks).toBe(tickArrRef);
    expect(pool.decayedWeights).toBe(decayArrRef);

    // Isolated trust vs grudge checks
    const biasBuffer = createStorytellerRuntimeBuffer();
    recordFactionNarrativeMemoryInPlace(biasBuffer, {
      kind: 'treaty_signed',
      factionId: 'ally_1',
      intensity: 1.0,
      tick: 100,
    });
    recordFactionNarrativeMemoryInPlace(biasBuffer, {
      kind: 'trade_boom',
      factionId: 'ally_1',
      intensity: 0.9,
      tick: 100,
    });
    recordFactionNarrativeMemoryInPlace(biasBuffer, {
      kind: 'betrayal_grudge',
      factionId: 'rival_1',
      intensity: 1.0,
      tick: 100,
    });
    recordFactionNarrativeMemoryInPlace(biasBuffer, {
      kind: 'border_skirmish',
      factionId: 'rival_1',
      intensity: 0.8,
      tick: 100,
    });

    const allyNow = createFactionNarrativeBiasOut();
    const rivalNow = createFactionNarrativeBiasOut();
    computeFactionNarrativeBiasInto(biasBuffer, 'ally_1', 100, allyNow);
    computeFactionNarrativeBiasInto(biasBuffer, 'rival_1', 100, rivalNow);

    expect(allyNow.trustBias).toBeGreaterThan(0.5);
    expect(allyNow.grudgeBias).toBe(0);
    expect(allyNow.netDisposition).toBeGreaterThan(0.5);
    expect(allyNow.lastEventLineFa).not.toMatch(ASCII_REGEX);

    expect(rivalNow.grudgeBias).toBeGreaterThan(0.7);
    expect(rivalNow.trustBias).toBe(0);
    expect(rivalNow.netDisposition).toBeLessThan(-0.7);

    // Verify soft time decay after 120 ticks
    const allyLater = createFactionNarrativeBiasOut();
    const rivalLater = createFactionNarrativeBiasOut();
    computeFactionNarrativeBiasInto(biasBuffer, 'ally_1', 220, allyLater);
    computeFactionNarrativeBiasInto(biasBuffer, 'rival_1', 220, rivalLater);

    expect(allyLater.trustBias).toBeGreaterThan(0);
    expect(allyLater.trustBias).toBeLessThan(allyNow.trustBias * 0.35);
    expect(rivalLater.grudgeBias).toBeGreaterThan(0);
    expect(rivalLater.grudgeBias).toBeLessThan(rivalNow.grudgeBias * 0.35);
  });

  it('is zero-allocation, deterministic, purely Persian, NaN/Infinity/negative-dt safe, and under 0.2ms per tick', () => {
    const a = createStorytellerRuntimeBuffer();
    const b = createStorytellerRuntimeBuffer();
    const pulseA = createStorytellerPulseSummaryOut();
    const pulseB = createStorytellerPulseSummaryOut();

    // Determinism across identical input sequences
    for (let i = 0; i < 40; i += 1) {
      const inp = {
        mainHouseLevel: 3,
        economyHealth: 0.58,
        security: i < 15 ? 0.25 : 0.78,
        happiness: 0.52,
        warCount: i < 15 ? 3 : 0,
        alliedCount: i < 15 ? 0 : 2,
        tradeCount: 2,
        climateStress: i < 15 ? 0.7 : 0.2,
        nesyanPresence: 0.4,
        crisesInLast24h: 1,
        activeCrisis: i === 6,
        tick: i + 1,
      };
      if (i % 7 === 0) {
        const mem = {
          kind: FACTION_NARRATIVE_MEMORY_KINDS[i % FACTION_NARRATIVE_MEMORY_KINDS.length],
          factionId: 'faction_east',
          intensity: 0.7,
          tick: i + 1,
        };
        recordFactionNarrativeMemoryInPlace(a, mem);
        recordFactionNarrativeMemoryInPlace(b, mem);
      }
      stepEmergentStorytellerInPlace(a, inp, 1.5);
      stepEmergentStorytellerInPlace(b, inp, 1.5);
    }

    summarizeStorytellerPulseInto(a, pulseA);
    summarizeStorytellerPulseInto(b, pulseB);
    expect(pulseA).toEqual(pulseB);

    // Pure Persian check over all frozen dictionaries and output summaries
    for (const phase of Object.keys(STORYTELLER_PHASE_LABELS_FA) as StorytellerPacingPhase[]) {
      expect(STORYTELLER_PHASE_LABELS_FA[phase]).not.toMatch(ASCII_REGEX);
      expect(STORYTELLER_PHASE_LINES_FA[phase]).not.toMatch(ASCII_REGEX);
    }
    for (const kind of FACTION_NARRATIVE_MEMORY_KINDS) {
      expect(FACTION_MEMORY_LINES_FA[kind]).not.toMatch(ASCII_REGEX);
    }
    expect(pulseA.phaseLabelFa).not.toMatch(ASCII_REGEX);
    expect(pulseA.phaseLineFa).not.toMatch(ASCII_REGEX);
    expect(pulseA.lastMemoryLineFa).not.toMatch(ASCII_REGEX);
    expect(pulseA.headlineFa).not.toMatch(ASCII_REGEX);

    // Corrupted non-finite / negative dt resilience
    const corrupt = createStorytellerRuntimeBuffer();
    const corruptPulse = createStorytellerPulseSummaryOut();
    recordFactionNarrativeMemoryInPlace(corrupt, {
      kind: 'heroic_victory',
      factionId: 'faction_safe',
      intensity: Number.NaN,
      tick: Number.NEGATIVE_INFINITY,
    });
    for (const badDt of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -50]) {
      stepEmergentStorytellerInPlace(
        corrupt,
        {
          mainHouseLevel: Number.NaN,
          economyHealth: Number.POSITIVE_INFINITY,
          security: Number.NEGATIVE_INFINITY,
          happiness: Number.NaN,
          warCount: -999,
          alliedCount: Number.NaN,
          tradeCount: Number.POSITIVE_INFINITY,
          climateStress: Number.NaN,
          nesyanPresence: Number.POSITIVE_INFINITY,
          crisesInLast24h: Number.NaN,
          tick: Number.NaN,
        },
        badDt,
      );
    }
    const outRef = summarizeStorytellerPulseInto(corrupt, corruptPulse);
    expect(outRef).toBe(corruptPulse);
    expect(Number.isFinite(corruptPulse.tensionScore)).toBe(true);
    expect(corruptPulse.tensionScore).toBeGreaterThanOrEqual(0);
    expect(corruptPulse.tensionScore).toBeLessThanOrEqual(100);
    expect(Number.isFinite(corruptPulse.crisisThrottleMultiplier)).toBe(true);
    expect(Number.isFinite(corruptPulse.boonOpportunityWeight)).toBe(true);
    expect(Number.isFinite(corruptPulse.dominantTrustBias)).toBe(true);
    expect(Number.isFinite(corruptPulse.dominantGrudgeBias)).toBe(true);

    // Performance check: strictly < 0.2ms per tick (1000 ticks in-place)
    const perfBuf = createStorytellerRuntimeBuffer();
    const perfPulse = createStorytellerPulseSummaryOut();
    const perfInput = {
      mainHouseLevel: 4,
      economyHealth: 0.62,
      security: 0.45,
      happiness: 0.58,
      warCount: 2,
      alliedCount: 1,
      tradeCount: 3,
      climateStress: 0.5,
      nesyanPresence: 0.35,
      crisesInLast24h: 1,
      activeCrisis: false,
    };
    const t0 = performance.now();
    for (let i = 0; i < 1000; i += 1) {
      stepEmergentStorytellerInPlace(perfBuf, perfInput, 1.0);
      if (i % 10 === 0) {
        summarizeStorytellerPulseInto(perfBuf, perfPulse);
      }
    }
    const avgMs = (performance.now() - t0) / 1000;
    expect(avgMs).toBeLessThan(0.2);
  });
});
