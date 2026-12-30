/**
 * Takvin Core Gameplay & Narrative Director Contracts
 *
 * Pure TypeScript contracts (NO `const enum` — strictly `as const` + numeric bitmasks)
 * for full Vite/esbuild/TypeScript compatibility and zero runtime overhead.
 */

export const GAMEPLAY_STATE_FLAGS = {
  NONE: 0,
  FIRST_15M_SHIELD: 1 << 0,
  LV1_CALM_LOCK: 1 << 1,
  MAIN_STORY_BEAT_ACTIVE: 1 << 2,
  NEAR_MISS_WINDOW_ACTIVE: 1 << 3,
  MERCY_BOON_ACTIVE: 1 << 4,
  DUNGEON_VENDETTA_PENDING: 1 << 5,
  EVENT_HORIZON_ACTIVE: 1 << 6,
  HARD_FAILURE_REINCARNATION_TRIGGERED: 1 << 7,
} as const;

export type GameplayStateFlagBit =
  (typeof GAMEPLAY_STATE_FLAGS)[keyof typeof GAMEPLAY_STATE_FLAGS];

export const NARRATIVE_EVENT_IDS = {
  NONE: 'NONE',
  EV_01_MAGMA_WATER_HOOK: 'EV_01_MAGMA_WATER_HOOK',
  EV_02_IRON_ULTIMATUM: 'EV_02_IRON_ULTIMATUM',
  EV_03_FIRST_DUNGEON_TEST: 'EV_03_FIRST_DUNGEON_TEST',
  EV_04_ECO_HAZARD_BUILDUP: 'EV_04_ECO_HAZARD_BUILDUP',
  EV_05_CRISIS_FOREWARN: 'EV_05_CRISIS_FOREWARN',
  EV_06_LAST_BREATH_NEAR_MISS: 'EV_06_LAST_BREATH_NEAR_MISS',
  EV_07_BOSS_VENDETTA: 'EV_07_BOSS_VENDETTA',
  EV_08_MERCY_BOON_RESCUE: 'EV_08_MERCY_BOON_RESCUE',
  EV_09_ANTI_BOREDOM_DISCOVERY: 'EV_09_ANTI_BOREDOM_DISCOVERY',
  EV_10_FACTION_BETRAYAL_PACT: 'EV_10_FACTION_BETRAYAL_PACT',
  EV_11_EVENT_HORIZON_CLIMAX: 'EV_11_EVENT_HORIZON_CLIMAX',
} as const;

export type NarrativeEventId =
  (typeof NARRATIVE_EVENT_IDS)[keyof typeof NARRATIVE_EVENT_IDS];

export const PLAYER_MEMORY_EVENT_CODES = {
  NONE: 0,
  DEFEAT_BOSS: 1,
  SAVED_ECOSYSTEM: 2,
  CITY_SAVED: 3,
  DUNGEON_CLEARED: 4,
  DIPLOMACY_SHIFT: 5,
} as const;

export type PlayerMemoryEventCode =
  (typeof PLAYER_MEMORY_EVENT_CODES)[keyof typeof PLAYER_MEMORY_EVENT_CODES];

export const DIRECTOR_UTILITY_EVENT_CODES = {
  NO_OP: 0,
  MERCY_BOON: 1,
  ECOSYSTEM_SURPRISE: 2,
  RELIC_DISCOVERY: 3,
  ECOSYSTEM_HAZARD: 4,
  CRISIS_FOREWARN: 5,
  BOSS_VENDETTA: 6,
  FACTION_DIPLOMACY: 7,
  EVENT_HORIZON: 8,
} as const;

export type DirectorUtilityEventCode =
  (typeof DIRECTOR_UTILITY_EVENT_CODES)[keyof typeof DIRECTOR_UTILITY_EVENT_CODES];

/** Hard safety ceilings from Command Room Spec */
export const DIRECTOR_SENSORY_CAPS = {
  MAX_ATMOSPHERE_TINT_WEIGHT: 0.22,
  MAX_FOG_DENSITY: 0.55,
  NESYAN_AUDIO_THRESHOLD: 0.35,
  NEAR_MISS_FOV_BOOST_DEG: 3.0,
  SOFT_LOCK_PRODUCTION_FLOOR: 0.5,
  SCHOOL_COUNTER_BONUS: 0.25,
  LAST_BREATH_REWARD_MULTIPLIER: 1.5,
  REINCARNATION_DAO_RETENTION: 0.3,
} as const;

export interface SystemSynergyModifiers {
  /** Minimum 0.5 anti-soft-lock production floor */
  readonly productionMultiplier: number;
  /** Research speed bonus (e.g. +0.15 on strategic EV_02 reply) */
  readonly researchSpeedBonus: number;
  /** Diplomacy speed bonus (e.g. +0.15 on EV_10 pact) */
  readonly diplomacySpeedBonus: number;
  /** Mana stone multiplier (e.g. 3.0 on EV_03 first dungeon win) */
  readonly manaStoneMultiplier: number;
  /** Crisis mitigation reward multiplier (1.5x during Last-Breath 90s window) */
  readonly resilienceRewardMultiplier: number;
  /** Counter-school combat advantage (+0.25) */
  readonly schoolCounterBonus: number;
}

/**
 * Mutable frame buffer passed strictly by React Ref into Three.js / WebAudio
 * (zero React.setState and zero allocations inside useFrame).
 */
export interface SensoryFeedbackFrameBuffer {
  tensionIndex: number;
  atmosphereTintWeight: number;
  fogDensity: number;
  cameraShakeIntensity: number;
  fovBoostDeg: number;
  nesyanSubBassActive: boolean;
  nesyanSubBassHz: number;
  lowPassAudioActive: boolean;
  stateFlags: number;
}

export interface CoreGameplayDirectorState {
  readonly mainHouseLevel: number;
  readonly activePlayMinutes: number;
  readonly cityHealth: number;
  readonly economyHealth: number;
  readonly resourceRatio: number;
  readonly ecosystemDanger: number;
  readonly recentDefeatWeight: number;
  readonly combatIntensity: number;
  readonly dungeonPressure: number;
  readonly nesyanPresence: number;
  readonly crisesInLast24h: number;
  readonly activeCrisis: boolean;
  readonly activeCrisisRemainingSec?: number;
  readonly activeCrisisMitigationPct?: number;
  readonly frontlineHealthPct?: number;
  readonly mainStoryBeatActive?: boolean;
  readonly evolutionStage?: number;
  readonly cityMorale?: number;
  readonly magmaHookResolved?: boolean;
  readonly ironUltimatumSeen?: boolean;
  readonly firstDungeonTested?: boolean;
  readonly factionDiplomacyShift?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly audioMuted?: boolean;
}

export interface GameplayTriggerEvent {
  readonly eventId: NarrativeEventId;
  readonly utilityEventCode: DirectorUtilityEventCode;
  readonly tensionIndex: number;
  readonly utilityScore: number;
  readonly linkedMemoryTargetId: number;
  readonly flags: number;
  readonly messageFa: string;
  readonly outcomeHintFa: string;
  readonly synergyModifiers: SystemSynergyModifiers;
}

export function createSensoryFeedbackFrameBuffer(): SensoryFeedbackFrameBuffer {
  return {
    tensionIndex: 0.1,
    atmosphereTintWeight: 0,
    fogDensity: 0.08,
    cameraShakeIntensity: 0,
    fovBoostDeg: 0,
    nesyanSubBassActive: false,
    nesyanSubBassHz: 42,
    lowPassAudioActive: false,
    stateFlags: GAMEPLAY_STATE_FLAGS.FIRST_15M_SHIELD | GAMEPLAY_STATE_FLAGS.LV1_CALM_LOCK,
  };
}
