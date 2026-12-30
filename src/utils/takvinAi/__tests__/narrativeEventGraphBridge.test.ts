import { describe, expect, it } from 'vitest';
import {
  DIRECTOR_SENSORY_CAPS,
  DIRECTOR_UTILITY_EVENT_CODES,
  GAMEPLAY_STATE_FLAGS,
  NARRATIVE_EVENT_IDS,
  PLAYER_MEMORY_EVENT_CODES,
  createSensoryFeedbackFrameBuffer,
  type CoreGameplayDirectorState,
} from '../../coreGameplayDirectorTypes';
import {
  PLAYER_NARRATIVE_MEMORY_CAPACITY,
  STORYTELLER_MAX_LOW_TENSION_TICKS,
  STORYTELLER_MIN_RELIEF_TICKS,
  computeRawTension,
  createDirectorDecisionOut,
  createStorytellerRuntimeBuffer,
  evaluateDirectorDecisionInto,
  findLatestPlayerMemoryTargetId,
  recordPlayerNarrativeMemoryInPlace,
  smoothTensionIndex,
} from '../emergentStorytellerEngine';
import {
  resolveEventGraphDecision,
  writeSensoryFeedbackBufferInPlace,
} from '../narrativeEventGraphBridge';
import { NARRATIVE_EVENT_COPY_FA, translateNarrativeEventFa } from '../takvinAiNarrativeDictionary';
import {
  LAST_BREATH_REWARD_MULTIPLIER,
  isLastBreathNearMissWindow,
  resolveCrisisResilienceRewardMultiplier,
} from '../../realTimeCrisisLifecycleEngine';

function baseState(overrides: Partial<CoreGameplayDirectorState> = {}): CoreGameplayDirectorState {
  return {
    mainHouseLevel: 3,
    activePlayMinutes: 25,
    cityHealth: 0.78,
    economyHealth: 0.75,
    resourceRatio: 0.72,
    ecosystemDanger: 0.15,
    recentDefeatWeight: 0,
    combatIntensity: 0.1,
    dungeonPressure: 0.1,
    nesyanPresence: 0.15,
    crisesInLast24h: 0,
    activeCrisis: false,
    mainStoryBeatActive: false,
    magmaHookResolved: true,
    ironUltimatumSeen: true,
    firstDungeonTested: true,
    ...overrides,
  };
}

describe('Narrative Event Graph Bridge & Unified Tension Director', () => {
  it('computes exact Command Room tension formula and EMA smoothing (alpha = 0.18)', () => {
    const raw = computeRawTension({
      cityHealth: 0.5,
      resourceRatio: 0.5,
      ecosystemDanger: 0.5,
      recentDefeatWeight: 0.5,
      combatIntensity: 0.5,
      dungeonPressure: 0.5,
    });
    // 0.24*0.5 + 0.16*0.5 + 0.16*0.5 + 0.18*0.5 + 0.14*0.5 + 0.12*0.5 = 0.5
    expect(raw).toBeCloseTo(0.5, 5);
    const next = smoothTensionIndex(0.1, raw);
    expect(next).toBeCloseTo(0.1 + 0.18 * (0.5 - 0.1), 5);
  });

  it('handles NaN and Infinity safely without corrupting tension or buffers', () => {
    const raw = computeRawTension({
      cityHealth: Number.NaN,
      resourceRatio: Number.POSITIVE_INFINITY,
      ecosystemDanger: Number.NEGATIVE_INFINITY,
      recentDefeatWeight: Number.NaN,
      combatIntensity: Number.POSITIVE_INFINITY,
      dungeonPressure: Number.NaN,
    });
    expect(Number.isFinite(raw)).toBe(true);
    expect(raw).toBeGreaterThanOrEqual(0);
    expect(raw).toBeLessThanOrEqual(1);
  });

  it('executes controlled First 15-Minute hooks (EV_01, EV_02, EV_03) with zero lethal PEAK_CRISIS at Lv.1', () => {
    const buf = createStorytellerRuntimeBuffer();

    const ev1 = resolveEventGraphDecision(
      buf,
      baseState({ mainHouseLevel: 1, activePlayMinutes: 1.5, magmaHookResolved: false }),
    );
    expect(ev1.eventId).toBe(NARRATIVE_EVENT_IDS.EV_01_MAGMA_WATER_HOOK);
    expect((ev1.flags & GAMEPLAY_STATE_FLAGS.LV1_CALM_LOCK) !== 0).toBe(true);
    expect(ev1.synergyModifiers.productionMultiplier).toBeGreaterThanOrEqual(1.2);

    const ev2 = resolveEventGraphDecision(
      buf,
      baseState({
        mainHouseLevel: 1,
        activePlayMinutes: 5,
        magmaHookResolved: true,
        ironUltimatumSeen: false,
      }),
    );
    expect(ev2.eventId).toBe(NARRATIVE_EVENT_IDS.EV_02_IRON_ULTIMATUM);
    expect(ev2.synergyModifiers.researchSpeedBonus).toBeCloseTo(0.15, 4);

    const ev3 = resolveEventGraphDecision(
      buf,
      baseState({
        mainHouseLevel: 2,
        activePlayMinutes: 10,
        magmaHookResolved: true,
        ironUltimatumSeen: true,
        firstDungeonTested: false,
      }),
    );
    expect(ev3.eventId).toBe(NARRATIVE_EVENT_IDS.EV_03_FIRST_DUNGEON_TEST);
    expect(ev3.synergyModifiers.manaStoneMultiplier).toBe(3.0);
  });

  it('enforces Mercy Guard (cityHealth < 0.25 or economyHealth < 0.25) -> EV_08 with score 1.0 and blocks PEAK_CRISIS', () => {
    const buf = createStorytellerRuntimeBuffer();
    buf.tensionIndex = 0.92;
    const ev = resolveEventGraphDecision(
      buf,
      baseState({ mainHouseLevel: 4, economyHealth: 0.18, cityHealth: 0.2 }),
    );
    expect(ev.eventId).toBe(NARRATIVE_EVENT_IDS.EV_08_MERCY_BOON_RESCUE);
    expect(ev.utilityScore).toBe(1.0);
    expect(buf.pacingPhase).toBe('recovery_boon');
    expect((ev.flags & GAMEPLAY_STATE_FLAGS.MERCY_BOON_ACTIVE) !== 0).toBe(true);
    expect(ev.synergyModifiers.productionMultiplier).toBeGreaterThanOrEqual(
      DIRECTOR_SENSORY_CAPS.SOFT_LOCK_PRODUCTION_FLOOR,
    );
  });

  it('enforces Story Yield when mainStoryBeatActive is true', () => {
    const buf = createStorytellerRuntimeBuffer();
    buf.tensionIndex = 0.9;
    const ev = resolveEventGraphDecision(
      buf,
      baseState({ mainHouseLevel: 4, mainStoryBeatActive: true }),
    );
    expect(ev.eventId).toBe(NARRATIVE_EVENT_IDS.NONE);
    expect(ev.utilityEventCode).toBe(DIRECTOR_UTILITY_EVENT_CODES.NO_OP);
    expect(ev.messageFa).toBe('');
  });

  it('triggers Anti-Boredom Discovery (EV_09) after 10 consecutive low-tension ticks', () => {
    const buf = createStorytellerRuntimeBuffer();
    const calm = baseState({
      mainHouseLevel: 3,
      cityHealth: 0.98,
      economyHealth: 0.96,
      resourceRatio: 0.95,
      ecosystemDanger: 0.02,
      combatIntensity: 0,
      dungeonPressure: 0,
    });
    let lastEvent = resolveEventGraphDecision(buf, calm);
    for (let i = 0; i < STORYTELLER_MAX_LOW_TENSION_TICKS; i += 1) {
      lastEvent = resolveEventGraphDecision(buf, calm);
    }
    expect(lastEvent.eventId).toBe(NARRATIVE_EVENT_IDS.EV_09_ANTI_BOREDOM_DISCOVERY);
  });

  it('links 16-slot player memory ring buffer overflow and triggers BOSS_VENDETTA (EV_07) with linkedMemoryTargetId', () => {
    const buf = createStorytellerRuntimeBuffer();
    for (let i = 1; i <= PLAYER_NARRATIVE_MEMORY_CAPACITY + 6; i += 1) {
      recordPlayerNarrativeMemoryInPlace(
        buf,
        i === PLAYER_NARRATIVE_MEMORY_CAPACITY + 5
          ? PLAYER_MEMORY_EVENT_CODES.DEFEAT_BOSS
          : PLAYER_MEMORY_EVENT_CODES.SAVED_ECOSYSTEM,
        1000 + i,
        i * 10,
      );
    }
    expect(buf.playerMemoryCount).toBe(PLAYER_NARRATIVE_MEMORY_CAPACITY);
    const bossId = findLatestPlayerMemoryTargetId(buf, PLAYER_MEMORY_EVENT_CODES.DEFEAT_BOSS);
    expect(bossId).toBe(1000 + PLAYER_NARRATIVE_MEMORY_CAPACITY + 5);

    buf.tensionIndex = 0.62;
    buf.ticksSinceLastCrisis = STORYTELLER_MIN_RELIEF_TICKS;
    const ev = resolveEventGraphDecision(
      buf,
      baseState({ mainHouseLevel: 3, combatIntensity: 0.6, dungeonPressure: 0.7 }),
    );
    expect(ev.eventId).toBe(NARRATIVE_EVENT_IDS.EV_07_BOSS_VENDETTA);
    expect(ev.linkedMemoryTargetId).toBe(bossId);
  });

  it('triggers EV_06 Last-Breath Near-Miss and caps sensory feedback buffer (tint <= 0.22, fog <= 0.55, reducedMotion shake === 0)', () => {
    const buf = createStorytellerRuntimeBuffer();
    const state = baseState({
      mainHouseLevel: 4,
      activeCrisis: true,
      activeCrisisRemainingSec: 45,
      activeCrisisMitigationPct: 90,
      nesyanPresence: 0.8,
      prefersReducedMotion: true,
      audioMuted: false,
    });
    const ev = resolveEventGraphDecision(buf, state);
    expect(ev.eventId).toBe(NARRATIVE_EVENT_IDS.EV_06_LAST_BREATH_NEAR_MISS);
    expect(ev.synergyModifiers.resilienceRewardMultiplier).toBe(LAST_BREATH_REWARD_MULTIPLIER);

    const sensory = createSensoryFeedbackFrameBuffer();
    writeSensoryFeedbackBufferInPlace(ev, state, sensory);
    expect(sensory.atmosphereTintWeight).toBeLessThanOrEqual(DIRECTOR_SENSORY_CAPS.MAX_ATMOSPHERE_TINT_WEIGHT);
    expect(sensory.fogDensity).toBeLessThanOrEqual(DIRECTOR_SENSORY_CAPS.MAX_FOG_DENSITY);
    expect(sensory.cameraShakeIntensity).toBe(0);
    expect(sensory.nesyanSubBassActive).toBe(true);

    // Muted disables audio completely
    writeSensoryFeedbackBufferInPlace(ev, { ...state, audioMuted: true }, sensory);
    expect(sensory.nesyanSubBassActive).toBe(false);
    expect(sensory.lowPassAudioActive).toBe(false);
  });

  it('verifies Last-Breath window helper on realTimeCrisisLifecycleEngine', () => {
    const now = 1_000_000;
    const active: any = {
      phase: 'active',
      phaseEndsAtMs: now + 60_000,
      mitigationProgress: 92,
      resolutionOutcome: 'ongoing',
    };
    expect(isLastBreathNearMissWindow(active, now)).toBe(true);
    const resolved: any = {
      ...active,
      phase: 'resolved',
      mitigationProgress: 100,
      resolutionOutcome: 'mitigated_early',
    };
    expect(resolveCrisisResilienceRewardMultiplier(resolved, now)).toBe(1.5);
  });

  it('contains pure Persian strings (zero Latin characters) for all 11 Event Graph nodes', () => {
    const asciiLetters = /[A-Za-z]/;
    const keys = Object.keys(NARRATIVE_EVENT_COPY_FA);
    expect(keys.length).toBe(11);
    for (const k of keys) {
      expect(asciiLetters.test(translateNarrativeEventFa(k, 'prompt'))).toBe(false);
      expect(asciiLetters.test(translateNarrativeEventFa(k, 'win'))).toBe(false);
      expect(asciiLetters.test(translateNarrativeEventFa(k, 'loss'))).toBe(false);
    }
  });

  it('prevents consecutive PEAK_CRISIS within MIN_RELIEF_TICKS = 8', () => {
    const buf = createStorytellerRuntimeBuffer();
    const out = createDirectorDecisionOut();
    buf.tensionIndex = 0.85;
    buf.ticksSinceLastCrisis = STORYTELLER_MIN_RELIEF_TICKS;

    evaluateDirectorDecisionInto(
      buf,
      { mainHouseLevel: 4, cityHealth: 0.4, economyHealth: 0.5, combatIntensity: 0.9, dungeonPressure: 0.9 },
      out,
    );
    expect(out.utilityEventCode).toBe(DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN);
    expect(buf.ticksSinceLastCrisis).toBe(0);

    // Next 7 ticks must NOT emit CRISIS_FOREWARN
    for (let i = 0; i < STORYTELLER_MIN_RELIEF_TICKS - 1; i += 1) {
      evaluateDirectorDecisionInto(
        buf,
        { mainHouseLevel: 4, cityHealth: 0.4, economyHealth: 0.5, combatIntensity: 0.9, dungeonPressure: 0.9 },
        out,
      );
      expect(out.utilityEventCode).not.toBe(DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN);
    }
  });
});
