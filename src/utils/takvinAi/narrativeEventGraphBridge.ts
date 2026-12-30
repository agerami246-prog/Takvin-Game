/**
 * Narrative Event Graph Bridge (Pure TypeScript, Zero React / Zero Three.js)
 *
 * Maps `StorytellerRuntimeBuffer` + `CoreGameplayDirectorState` into the 11-node
 * Command Room Event Graph (`EV_01`..`EV_11`), pure Persian dictionary copy,
 * system synergy modifiers, and bounded `SensoryFeedbackFrameBuffer` mutations.
 */

import { clampFinite } from './prngAndSecurity';
import {
  createDirectorDecisionOut,
  evaluateDirectorDecisionInto,
  type DirectorDecisionOut,
  type StorytellerRuntimeBuffer,
} from './emergentStorytellerEngine';
import { translateNarrativeEventFa } from './takvinAiNarrativeDictionary';
import {
  DIRECTOR_SENSORY_CAPS,
  DIRECTOR_UTILITY_EVENT_CODES,
  GAMEPLAY_STATE_FLAGS,
  NARRATIVE_EVENT_IDS,
  type CoreGameplayDirectorState,
  type GameplayTriggerEvent,
  type NarrativeEventId,
  type SensoryFeedbackFrameBuffer,
  type SystemSynergyModifiers,
} from '../coreGameplayDirectorTypes';

const DEFAULT_SYNERGY: SystemSynergyModifiers = Object.freeze({
  productionMultiplier: 1.0,
  researchSpeedBonus: 0,
  diplomacySpeedBonus: 0,
  manaStoneMultiplier: 1.0,
  resilienceRewardMultiplier: 1.0,
  schoolCounterBonus: DIRECTOR_SENSORY_CAPS.SCHOOL_COUNTER_BONUS,
});

const SCRATCH_DECISION: DirectorDecisionOut = createDirectorDecisionOut();

export function resolveEventGraphDecision(
  buffer: StorytellerRuntimeBuffer,
  state: CoreGameplayDirectorState,
): GameplayTriggerEvent {
  const level = Math.floor(clampFinite(state.mainHouseLevel, 1, 5, 1));
  const activeMinutes = clampFinite(state.activePlayMinutes, 0, 100_000, 0);
  const cityHealth = clampFinite(state.cityHealth, 0, 1, 0.8);
  const econHealth = clampFinite(state.economyHealth, 0, 1, 0.8);
  const nesyan = clampFinite(state.nesyanPresence, 0, 1, 0);
  const evoStage = Math.floor(clampFinite(state.evolutionStage, 1, 6, 1));
  const cityMorale = clampFinite(state.cityMorale, 0, 1, 0.75);
  const activeCrisis = Boolean(state.activeCrisis);
  const remainingSec = clampFinite(state.activeCrisisRemainingSec, 0, 86_400, 999);
  const mitigationPct = clampFinite(state.activeCrisisMitigationPct, 0, 100, 0);
  const frontlinePct = clampFinite(state.frontlineHealthPct, 0, 100, 100);
  const storyBeat = Boolean(state.mainStoryBeatActive);

  let flags = GAMEPLAY_STATE_FLAGS.NONE;
  if (activeMinutes <= 15) flags |= GAMEPLAY_STATE_FLAGS.FIRST_15M_SHIELD;
  if (level <= 1) flags |= GAMEPLAY_STATE_FLAGS.LV1_CALM_LOCK;
  if (storyBeat) flags |= GAMEPLAY_STATE_FLAGS.MAIN_STORY_BEAT_ACTIVE;

  const decision = evaluateDirectorDecisionInto(
    buffer,
    {
      mainHouseLevel: level,
      cityHealth,
      economyHealth: econHealth,
      resourceRatio: state.resourceRatio,
      ecosystemDanger: state.ecosystemDanger,
      recentDefeatWeight: state.recentDefeatWeight,
      combatIntensity: state.combatIntensity,
      dungeonPressure: state.dungeonPressure,
      nesyanPresence: nesyan,
      crisesInLast24h: state.crisesInLast24h,
      activeCrisis,
      mainStoryBeatActive: storyBeat,
      factionDiplomacyShift: state.factionDiplomacyShift,
      evolutionStage: evoStage,
    },
    SCRATCH_DECISION,
  );

  // Story Yield always returns NONE cleanly
  if (decision.storyYielded) {
    return {
      eventId: NARRATIVE_EVENT_IDS.NONE,
      utilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.NO_OP,
      tensionIndex: decision.tensionIndex,
      utilityScore: 0,
      linkedMemoryTargetId: 0,
      flags,
      messageFa: '',
      outcomeHintFa: '',
      synergyModifiers: DEFAULT_SYNERGY,
    };
  }

  // Hard Failure Reincarnation Trigger (Act 3 Climax)
  const hardFailure =
    nesyan >= 1.0 || (level >= 4 && cityMorale <= 0);
  if (hardFailure) {
    flags |= GAMEPLAY_STATE_FLAGS.HARD_FAILURE_REINCARNATION_TRIGGERED;
    flags |= GAMEPLAY_STATE_FLAGS.EVENT_HORIZON_ACTIVE;
    return {
      eventId: NARRATIVE_EVENT_IDS.EV_11_EVENT_HORIZON_CLIMAX,
      utilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.EVENT_HORIZON,
      tensionIndex: decision.tensionIndex,
      utilityScore: 1.0,
      linkedMemoryTargetId: 0,
      flags,
      messageFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_11_EVENT_HORIZON_CLIMAX, 'loss'),
      outcomeHintFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_11_EVENT_HORIZON_CLIMAX, 'prompt'),
      synergyModifiers: DEFAULT_SYNERGY,
    };
  }

  // Mercy Guard overrides all non-story events
  if (decision.mercyGuardTriggered) {
    flags |= GAMEPLAY_STATE_FLAGS.MERCY_BOON_ACTIVE;
    return {
      eventId: NARRATIVE_EVENT_IDS.EV_08_MERCY_BOON_RESCUE,
      utilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.MERCY_BOON,
      tensionIndex: decision.tensionIndex,
      utilityScore: 1.0,
      linkedMemoryTargetId: 0,
      flags,
      messageFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_08_MERCY_BOON_RESCUE, 'prompt'),
      outcomeHintFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_08_MERCY_BOON_RESCUE, 'win'),
      synergyModifiers: {
        ...DEFAULT_SYNERGY,
        productionMultiplier: Math.max(DIRECTOR_SENSORY_CAPS.SOFT_LOCK_PRODUCTION_FLOOR, 0.75),
      },
    };
  }

  // Last-Breath Near-Miss Window (final 90s with 85..99% progress or frontline < 15%)
  const inNearMissWindow =
    activeCrisis &&
    ((remainingSec <= 90 && mitigationPct >= 85 && mitigationPct < 100) || frontlinePct < 15);
  if (inNearMissWindow) {
    flags |= GAMEPLAY_STATE_FLAGS.NEAR_MISS_WINDOW_ACTIVE;
    return {
      eventId: NARRATIVE_EVENT_IDS.EV_06_LAST_BREATH_NEAR_MISS,
      utilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN,
      tensionIndex: decision.tensionIndex,
      utilityScore: 0.95,
      linkedMemoryTargetId: decision.linkedMemoryTargetId,
      flags,
      messageFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_06_LAST_BREATH_NEAR_MISS, 'prompt'),
      outcomeHintFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_06_LAST_BREATH_NEAR_MISS, 'win'),
      synergyModifiers: {
        ...DEFAULT_SYNERGY,
        resilienceRewardMultiplier: DIRECTOR_SENSORY_CAPS.LAST_BREATH_REWARD_MULTIPLIER,
      },
    };
  }

  // First 15-Minute Controlled Narrative Hooks (zero lethal PEAK_CRISIS at Lv.1)
  if (activeMinutes <= 3.5 && level <= 1 && !state.magmaHookResolved) {
    return {
      eventId: NARRATIVE_EVENT_IDS.EV_01_MAGMA_WATER_HOOK,
      utilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_SURPRISE,
      tensionIndex: decision.tensionIndex,
      utilityScore: 0.85,
      linkedMemoryTargetId: 0,
      flags,
      messageFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_01_MAGMA_WATER_HOOK, 'prompt'),
      outcomeHintFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_01_MAGMA_WATER_HOOK, 'win'),
      synergyModifiers: {
        ...DEFAULT_SYNERGY,
        productionMultiplier: 1.2,
      },
    };
  }

  if (activeMinutes >= 4 && activeMinutes <= 7 && !state.ironUltimatumSeen) {
    return {
      eventId: NARRATIVE_EVENT_IDS.EV_02_IRON_ULTIMATUM,
      utilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.FACTION_DIPLOMACY,
      tensionIndex: decision.tensionIndex,
      utilityScore: 0.8,
      linkedMemoryTargetId: 0,
      flags,
      messageFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_02_IRON_ULTIMATUM, 'prompt'),
      outcomeHintFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_02_IRON_ULTIMATUM, 'win'),
      synergyModifiers: {
        ...DEFAULT_SYNERGY,
        researchSpeedBonus: 0.15,
      },
    };
  }

  if (activeMinutes >= 8 && activeMinutes <= 15 && level >= 2 && !state.firstDungeonTested) {
    return {
      eventId: NARRATIVE_EVENT_IDS.EV_03_FIRST_DUNGEON_TEST,
      utilityEventCode: DIRECTOR_UTILITY_EVENT_CODES.BOSS_VENDETTA,
      tensionIndex: decision.tensionIndex,
      utilityScore: 0.82,
      linkedMemoryTargetId: decision.linkedMemoryTargetId,
      flags,
      messageFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_03_FIRST_DUNGEON_TEST, 'prompt'),
      outcomeHintFa: translateNarrativeEventFa(NARRATIVE_EVENT_IDS.EV_03_FIRST_DUNGEON_TEST, 'win'),
      synergyModifiers: {
        ...DEFAULT_SYNERGY,
        manaStoneMultiplier: 3.0,
      },
    };
  }

  // Map Utility Director decision to Event Graph node
  let eventId: NarrativeEventId = NARRATIVE_EVENT_IDS.NONE;
  let synergy: SystemSynergyModifiers = DEFAULT_SYNERGY;

  switch (decision.utilityEventCode) {
    case DIRECTOR_UTILITY_EVENT_CODES.EVENT_HORIZON:
      eventId = NARRATIVE_EVENT_IDS.EV_11_EVENT_HORIZON_CLIMAX;
      flags |= GAMEPLAY_STATE_FLAGS.EVENT_HORIZON_ACTIVE;
      break;
    case DIRECTOR_UTILITY_EVENT_CODES.BOSS_VENDETTA:
      eventId = NARRATIVE_EVENT_IDS.EV_07_BOSS_VENDETTA;
      flags |= GAMEPLAY_STATE_FLAGS.DUNGEON_VENDETTA_PENDING;
      break;
    case DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN:
      eventId = NARRATIVE_EVENT_IDS.EV_05_CRISIS_FOREWARN;
      break;
    case DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_HAZARD:
      eventId = NARRATIVE_EVENT_IDS.EV_04_ECO_HAZARD_BUILDUP;
      break;
    case DIRECTOR_UTILITY_EVENT_CODES.FACTION_DIPLOMACY:
      eventId = NARRATIVE_EVENT_IDS.EV_10_FACTION_BETRAYAL_PACT;
      synergy = { ...DEFAULT_SYNERGY, diplomacySpeedBonus: 0.15 };
      break;
    case DIRECTOR_UTILITY_EVENT_CODES.ECOSYSTEM_SURPRISE:
    case DIRECTOR_UTILITY_EVENT_CODES.RELIC_DISCOVERY:
      eventId = NARRATIVE_EVENT_IDS.EV_09_ANTI_BOREDOM_DISCOVERY;
      break;
    default:
      eventId = NARRATIVE_EVENT_IDS.NONE;
      break;
  }

  return {
    eventId,
    utilityEventCode: decision.utilityEventCode,
    tensionIndex: decision.tensionIndex,
    utilityScore: decision.utilityScore,
    linkedMemoryTargetId: decision.linkedMemoryTargetId,
    flags,
    messageFa: eventId === NARRATIVE_EVENT_IDS.NONE ? '' : translateNarrativeEventFa(eventId, 'prompt'),
    outcomeHintFa: eventId === NARRATIVE_EVENT_IDS.NONE ? '' : translateNarrativeEventFa(eventId, 'win'),
    synergyModifiers: synergy,
  };
}

/**
 * Writes sensory feedback directly into a pre-allocated mutable ref buffer (Zero-Allocation).
 * Enforces Command Room hard caps:
 * - atmosphereTintWeight <= 0.22
 * - fogDensity <= 0.55
 * - cameraShakeIntensity === 0 when prefersReducedMotion is true
 * - nesyanSubBassActive ONLY when nesyanPresence > 0.35 and !audioMuted
 */
export function writeSensoryFeedbackBufferInPlace(
  trigger: GameplayTriggerEvent,
  state: CoreGameplayDirectorState,
  out: SensoryFeedbackFrameBuffer,
): SensoryFeedbackFrameBuffer {
  const t = clampFinite(trigger.tensionIndex, 0, 1, 0.1);
  const nesyan = clampFinite(state.nesyanPresence, 0, 1, 0);
  const reducedMotion = Boolean(state.prefersReducedMotion);
  const muted = Boolean(state.audioMuted);
  const nearMiss = (trigger.flags & GAMEPLAY_STATE_FLAGS.NEAR_MISS_WINDOW_ACTIVE) !== 0;

  out.tensionIndex = t;
  out.atmosphereTintWeight = clampFinite(
    t * 0.2 + nesyan * 0.08,
    0,
    DIRECTOR_SENSORY_CAPS.MAX_ATMOSPHERE_TINT_WEIGHT,
    0,
  );
  out.fogDensity = clampFinite(
    0.08 + t * 0.34 + nesyan * 0.18,
    0.05,
    DIRECTOR_SENSORY_CAPS.MAX_FOG_DENSITY,
    0.1,
  );
  out.cameraShakeIntensity = reducedMotion
    ? 0
    : nearMiss
      ? 0.28
      : t >= 0.68
        ? clampFinite((t - 0.68) * 0.45, 0, 0.18, 0)
        : 0;
  out.fovBoostDeg =
    !reducedMotion && nearMiss ? DIRECTOR_SENSORY_CAPS.NEAR_MISS_FOV_BOOST_DEG : 0;

  const subBassOn =
    !muted && nesyan > DIRECTOR_SENSORY_CAPS.NESYAN_AUDIO_THRESHOLD;
  out.nesyanSubBassActive = subBassOn;
  out.nesyanSubBassHz = subBassOn
    ? clampFinite(42 + (nesyan - 0.35) * 40, 42, 68, 42)
    : 42;
  out.lowPassAudioActive = !muted && nearMiss;
  out.stateFlags = trigger.flags;
  return out;
}
