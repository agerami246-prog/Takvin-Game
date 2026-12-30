/**
 * TakvinGenesisAI (v1 MVP) — Core Data Contracts & Cosmic Constants
 * Offline-first, pure TypeScript, zero external/eval/WebGL dependencies.
 */

export const AI_BRAIN_VERSION = 1 as const;
export const AI_BRAIN_STORAGE_PREFIX = 'takvin_ai_brain_v1_' as const;

export const META_PROFILE_DIM = 16 as const;
export const SPATIAL_GRID_SIZE = 32 as const;
export const SPATIAL_CHANNELS = 4 as const;
export const SPATIAL_BUFFER_LEN = SPATIAL_GRID_SIZE * SPATIAL_GRID_SIZE * SPATIAL_CHANNELS; // 4096

export const MAX_AGENTS_LOD = 64 as const;
export const AGENT_NEEDS_COUNT = 4 as const;
export const MAX_RULES_PER_AGENT = 2 as const;
export const MAX_PROCESSED_DIRECTIVES = 128 as const;

/**
 * چرخه ۴ مکتب کیهانی:
 * 0: علم > 1: اسطوره > 2: عرفان > 3: جادو > 0
 */
export type CosmicSchoolId = 0 | 1 | 2 | 3;

export const COSMIC_SCHOOL_IDS: readonly CosmicSchoolId[] = Object.freeze([0, 1, 2, 3]);

export const COSMIC_SCHOOL_LABELS_FA: Readonly<Record<CosmicSchoolId, string>> = Object.freeze({
  0: 'علم',
  1: 'اسطوره',
  2: 'عرفان',
  3: 'جادو',
});

/**
 * Returns true if `attacker` beats `defender` under `0 > 1 > 2 > 3 > 0`.
 */
export function doesSchoolBeat(attacker: CosmicSchoolId, defender: CosmicSchoolId): boolean {
  return ((attacker + 1) % 4) === defender;
}

/**
 * Returns the school that counters (beats) `target` under `0 > 1 > 2 > 3 > 0`.
 */
export function getCounterSchool(target: CosmicSchoolId): CosmicSchoolId {
  return (((target + 3) % 4) as CosmicSchoolId);
}

export function sanitizeCosmicSchoolId(value: unknown, fallback: CosmicSchoolId = 0): CosmicSchoolId {
  if (value === 0 || value === 1 || value === 2 || value === 3) return value;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const normalized = ((Math.floor(value) % 4) + 4) % 4;
    return normalized as CosmicSchoolId;
  }
  return fallback;
}

export type ThermalTier = 'cool' | 'warm' | 'hot';

export type CosmicSchool = CosmicSchoolId;

export type WhitelistedAiAction =
  | 'NO_OP'
  | 'SHIFT_NESYAN_SCHOOL'
  | 'ISSUE_CRISIS_FOREWARNING'
  | 'PROPOSE_CITY_PACT'
  | 'PROPOSE_EMERGENT_BUILDING'
  | 'PROPOSE_REACTIVE_JOB'
  | 'TRIGGER_ADVISOR_REPORT';

export const WHITELISTED_AI_ACTIONS: readonly WhitelistedAiAction[] = Object.freeze([
  'NO_OP',
  'SHIFT_NESYAN_SCHOOL',
  'ISSUE_CRISIS_FOREWARNING',
  'PROPOSE_CITY_PACT',
  'PROPOSE_EMERGENT_BUILDING',
  'PROPOSE_REACTIVE_JOB',
  'TRIGGER_ADVISOR_REPORT',
]);

export interface SpatialCellUpdate {
  readonly x: number;
  readonly y: number;
  readonly channel: 0 | 1 | 2 | 3;
  readonly value: number;
}

export type KoppenClimateId = number;

export type PrecipType = 'none' | 'rain' | 'snow' | 'ash' | 'ether';

export type CulturalTendencyKey =
  | 'desert_engineering'
  | 'maritime_trade'
  | 'alpine_resilience'
  | 'volcanic_forging'
  | 'origin_mysticism';

export interface CulturalMemoryState {
  readonly desert_engineering: number;
  readonly maritime_trade: number;
  readonly alpine_resilience: number;
  readonly volcanic_forging: number;
  readonly origin_mysticism: number;
  readonly generationCount: number;
  readonly survivedCrisesCount: number;
  readonly dominantTendency: CulturalTendencyKey;
}

export interface ClimateDeltaCell {
  readonly idx: number;
  readonly climateId: KoppenClimateId;
}

export interface CompactEcosystemDelta {
  readonly culturalMemory: CulturalMemoryState;
  readonly climateDeltaCells: readonly ClimateDeltaCell[];
}

export interface SensoryFeedbackSignal {
  readonly tensionLevel: number;
  readonly biomeShiftRatio: number;
  readonly nesyanPresence: number;
  readonly dominantClimateId: KoppenClimateId;
  readonly fogDensity: number;
  readonly precipType: PrecipType;
  readonly precipIntensity: number;
  readonly atmosphereTintHex: string;
  readonly atmosphereTintBlendWeight: number;
  readonly audioAmbienceKey: string;
}

export interface PlanetTelemetrySnapshot {
  readonly nowMs: number;
  readonly saveId: string;
  readonly realmId: string;
  readonly unlockLayer: number;
  /** سلامت اقتصادی در بازه [0, 1]؛ زیر 0.25 هیچ بحرانی صادر نمی‌شود */
  readonly economyHealth: number;
  readonly population: number;
  /** رضایت و شادی مردم در بازه [0, 1] */
  readonly happiness: number;
  /** امنیت شهر در بازه [0, 1] */
  readonly security: number;
  readonly warCount: number;
  readonly alliedCount: number;
  readonly tradeCount: number;
  readonly cityCount: number;
  readonly dominantPlayerSchool: CosmicSchoolId;
  readonly schoolScores?: readonly [number, number, number, number];
  readonly thermalTier: ThermalTier;
  readonly isPaused?: boolean;
  readonly spatialUpdates?: readonly SpatialCellUpdate[];
  /** سیگنال‌های اختیاری نیاز شهر برای صدور پیشنهاد HITL بنای نوظهور یا شغل واکنشی */
  readonly cityNeedsEmergentBuilding?: boolean;
  readonly cityNeedsReactiveJob?: boolean;
  readonly activeCityId?: string;
  /** اطلاعات اختیاری فیزیک و انحراف محوری سیاره برای مدل‌سازی اقلیم */
  readonly planetIndex?: number;
  readonly axialTiltFactor?: number;
  readonly surfaceTempC?: number;
  readonly originEnergyDensity?: number;
  readonly tectonicStability?: number;
  readonly atmosphereDensity?: number;
  /** پرچم سپر خط داستانی اصلی (Story Yield): در صورت true هیچ مأموریت جدیدی صادر نمی‌شود */
  readonly mainStoryBeatActive?: boolean;
}

export interface AiActionProposal {
  readonly action: WhitelistedAiAction;
  readonly timestampMs: number;
  /** توضیح فارسی کوتاه و ادبی برای نمایش اختیاری به بازیکن (بدون واژگان فنی) */
  readonly messageFa: string;
  readonly nesyanSchool?: CosmicSchoolId;
  readonly crisisSeverity?: number;
  readonly pactStrength?: number;
  readonly targetCityQuota?: number;
  readonly advisorCategory?: 'economy' | 'diplomacy' | 'defense' | 'balance';
  readonly cityProposalId?: string;
  readonly cityProposalReasonKey?: string;
  readonly requiresHumanApproval?: boolean;
  /** خلاصه فارسی زنجیره برنامه‌ریزی هدف‌محور جناح (اختیاری) */
  readonly goapGoalId?: string;
  readonly goapPlanSummaryFa?: string;
  readonly goapStepLabelsFa?: readonly string[];
}

export type AiDirectiveType =
  | 'SET_BIAS'
  | 'SHIFT_EVOLUTION_RATE'
  | 'PAUSE_EVOLUTION'
  | 'KILL_SWITCH'
  | 'RESET_GENOME';

export interface AiDirectivePayload {
  /** برای SET_BIAS: بردار ۴ بعدی در بازه [-1, 1] */
  readonly biasVector?: readonly [number, number, number, number];
  /** برای SHIFT_EVOLUTION_RATE: ضریب تکامل در بازه [0, 3] */
  readonly evolutionRate?: number;
  /** برای PAUSE_EVOLUTION */
  readonly paused?: boolean;
  /** برای KILL_SWITCH */
  readonly active?: boolean;
  /** برای RESET_GENOME: بذر اختیاری جدید */
  readonly newSeed?: number;
}

export type DirectiveSource = 'local_gm' | 'remote_signed';

export interface AiDirective {
  readonly directiveId: string;
  readonly type: AiDirectiveType;
  readonly issuedAtMs: number;
  readonly expiresAtMs: number;
  readonly payload: AiDirectivePayload;
  readonly signature: string;
  readonly issuer?: string;
  readonly targetRealmId?: string;
  readonly source?: DirectiveSource;
  readonly value?: unknown;
}

export type DirectiveRejectReason =
  | 'MALFORMED'
  | 'EXPIRED'
  | 'DUPLICATE'
  | 'INVALID_SIGNATURE'
  | 'UNSUPPORTED_TYPE'
  | 'UNAUTHORIZED_SOURCE'
  | 'REALM_MISMATCH';

export interface DirectiveApplyResult {
  readonly ok: boolean;
  readonly directiveId: string;
  readonly reason?: DirectiveRejectReason;
  readonly appliedType?: AiDirectiveType;
}

export interface SerializedVmState {
  readonly generation: number;
  readonly diversityScore: number;
  readonly bestFitness: number;
  readonly activeAgentCount: number;
  readonly hunger: number[];
  readonly safety: number[];
  readonly comfort: number[];
  readonly curiosity: number[];
  readonly energy: number[];
  readonly posX: number[];
  readonly posY: number[];
  readonly fitness: number[];
  readonly defaultAction: number[];
  readonly rule0Sensor: number[];
  readonly rule0Op: number[];
  readonly rule0Threshold: number[];
  readonly rule0Action: number[];
  readonly rule0Weight: number[];
  readonly rule1Sensor: number[];
  readonly rule1Op: number[];
  readonly rule1Threshold: number[];
  readonly rule1Action: number[];
  readonly rule1Weight: number[];
  readonly schoolBias: number[];
}

export interface AiRollbackSnapshot {
  readonly nesyanSchool: CosmicSchoolId;
  readonly nesyanAdaptationScore: number;
  readonly evolutionRate: number;
  readonly evolutionPaused: boolean;
  readonly killSwitchActive: boolean;
  readonly biasVector: [number, number, number, number];
  readonly vmState: SerializedVmState;
  readonly capturedAtMs: number;
  readonly sourceDirectiveId: string;
}

export interface SerializedAiBrain {
  readonly version: number;
  readonly schemaVersion?: 2;
  readonly saveId: string;
  readonly realmId: string;
  readonly seed: number;
  readonly prngState: number;
  readonly createdAtMs: number;
  readonly lastTickAtMs: number;
  readonly totalTicks: number;
  readonly activePlayMs: number;
  readonly metaProfile: number[];
  readonly spatialMap: number[];
  readonly vmState: SerializedVmState;
  readonly nesyanSchool: CosmicSchoolId;
  readonly nesyanAdaptationScore: number;
  readonly evolutionRate: number;
  readonly evolutionPaused: boolean;
  readonly killSwitchActive: boolean;
  readonly biasVector: [number, number, number, number];
  readonly crisisTimestampsMs: number[];
  readonly lastCrisisAtMs: number;
  readonly lastAdvisorReportAtMs: number;
  readonly lastPactProposalAtMs: number;
  readonly processedDirectiveIds: string[];
  readonly rollbackSnapshot: AiRollbackSnapshot | null;
  readonly culturalMemory?: CulturalMemoryState;
  readonly climateDeltaCells?: readonly ClimateDeltaCell[];
  readonly diplomacyState?: CompactDiplomacyState;
  readonly chronicleState?: CompactChronicleState;
  readonly faunaState?: CompactFaunaState;
  readonly weaponDoctrineState?: CompactWeaponDoctrineState;
  readonly checksum: string;
}

export interface FastForwardResult {
  readonly elapsedMs: number;
  readonly simulatedSteps: number;
  readonly durationMs: number;
  readonly generationsEvolved: number;
  readonly cappedByBudget: boolean;
}

export interface DevInspectorSnapshot {
  readonly version: number;
  readonly saveId: string;
  readonly realmId: string;
  readonly totalTicks: number;
  readonly activePlayMs: number;
  readonly generation: number;
  readonly diversityScore: number;
  readonly bestFitness: number;
  readonly activeAgentLod: number;
  readonly nesyanSchool: CosmicSchoolId;
  readonly nesyanSchoolLabelFa: string;
  readonly nesyanAdaptationScore: number;
  readonly evolutionRate: number;
  readonly evolutionPaused: boolean;
  readonly killSwitchActive: boolean;
  readonly thermalTier: ThermalTier;
  readonly thermalDegradationFactor: number;
  readonly crisesInLast24h: number;
  readonly metaProfile: readonly number[];
  readonly biasVector: readonly [number, number, number, number];
  readonly processedDirectivesCount: number;
  readonly hasRollbackSnapshot: boolean;
  readonly lastAction: WhitelistedAiAction;
  readonly dominantClimateId?: KoppenClimateId;
  readonly culturalDominantTendency?: CulturalTendencyKey;
  readonly activeFactionCount?: number;
  readonly warRelationRatio?: number;
  readonly activeArcCount?: number;
  readonly chronicleCount?: number;
  readonly storyYieldActive?: boolean;
  readonly domesticFaunaPop?: number;
  readonly wildFaunaPop?: number;
  readonly mythicalAwakenedCount?: number;
  readonly mythicWeaponsUnlocked?: number;
  readonly dominantWeaponArchetype?: WeaponArchetypeKey;
  // Dev-only live dashboard extensions (NEVER serialized in schemaVersion 2)
  readonly devTraceEnabled?: boolean;
  readonly lastTickDurationMs?: number;
  readonly devTraceEvents?: readonly DevTraceEvent[];
  readonly culturalMemory?: CulturalMemoryState;
  readonly factions?: readonly FactionSummary[];
  readonly activeArcs?: readonly ChronicleArcRecord[];
  readonly chronicleEntries?: readonly ChronicleEntry[];
  readonly faunaSummary?: FaunaEcosystemSummary;
  readonly weaponDoctrineSummary?: WeaponDoctrineSummary;
  readonly weaponDoctrines?: readonly RaceWeaponBlueprint[];
  readonly workshopInteriorSnapshot?: WorkshopInteriorSnapshot;
}

export interface DevTraceEvent {
  readonly seq: number;
  readonly category:
    | 'core_crisis'
    | 'climate'
    | 'diplomacy'
    | 'chronicle'
    | 'fauna_weapons'
    | 'workshop';
  readonly eventKey: string;
  readonly reasonKey: string;
  readonly tickIndex: number;
  readonly timestampMs: number;
  readonly numericMeta?: Readonly<Record<string, number>>;
}

export type DeserializeErrorCode =
  | 'INVALID_PAYLOAD'
  | 'CHECKSUM_MISMATCH'
  | 'SCOPE_MISMATCH'
  | 'FUTURE_VERSION';

export interface BrainMigrationResult {
  readonly migrated: boolean;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly brain: SerializedAiBrain;
}

// ---------------------------------------------------------------------------
// Phase 5 — Faction Diplomacy & Dynamic Chronicle Contracts (Canon Guard)
// ---------------------------------------------------------------------------

export const MAX_ACTIVE_FACTIONS = 6 as const;
export const MAX_FACTION_PAIRS = 36 as const;
export const MAX_ACTIVE_CHRONICLE_ARCS = 3 as const;
export const MAX_RECENT_ARC_TEMPLATES = 4 as const;
export const MAX_CHRONICLE_ENTRIES = 24 as const;
export const DIPLOMACY_SUB_SEED_MASK = 0x51a7c3 as const;
export const CHRONICLE_SUB_SEED_MASK = 0x9e3779 as const;
export const CHRONICLE_ARC_LAYER = 'emergent_side_arc' as const;
export const CHRONICLE_ARC_ID_PREFIX = 'ai_arc_' as const;

export type DiplomacyStance =
  | 'allied'
  | 'trade_pact'
  | 'neutral'
  | 'rivalry'
  | 'war'
  | 'rebellion_risk';

export const DIPLOMACY_STANCES: readonly DiplomacyStance[] = Object.freeze([
  'allied',
  'trade_pact',
  'neutral',
  'rivalry',
  'war',
  'rebellion_risk',
]);

export type DiplomaticEventType =
  | 'FACTION_PACT_SIGNED'
  | 'FACTION_WAR_DECLARED'
  | 'FACTION_REBELLION_BREWING'
  | 'FACTION_TRUCE_SEEKING'
  | 'FACTION_REBUILDING_MEDIATION';

export const DIPLOMATIC_EVENT_TYPES: readonly DiplomaticEventType[] = Object.freeze([
  'FACTION_PACT_SIGNED',
  'FACTION_WAR_DECLARED',
  'FACTION_REBELLION_BREWING',
  'FACTION_TRUCE_SEEKING',
  'FACTION_REBUILDING_MEDIATION',
]);

export interface DiplomaticEventRecord {
  readonly type: DiplomaticEventType;
  readonly tick: number;
  readonly timestampMs: number;
  readonly actorFactionId: string;
  readonly targetFactionId: string;
  readonly severity: number;
  readonly stanceAfter: DiplomacyStance;
  readonly reasonKey: string;
}

export interface FactionSummary {
  readonly factionId: string;
  readonly raceIndex: number;
  readonly raceId: string;
  readonly archetypeKey: string;
  readonly climateAdaptKey: string;
  readonly preferredSchool: CosmicSchoolId;
  readonly culturalAffinity: CulturalTendencyKey;
  readonly storyProtected: boolean;
  readonly power: number;
  readonly stability: number;
  readonly warExhaustion: number;
  readonly playerAffinity: number;
  readonly playerStance: DiplomacyStance;
  readonly eliminated: boolean;
  readonly rebuildingMediation: boolean;
  readonly defeatCount: number;
}

export interface CompactFactionState {
  readonly factionId: string;
  readonly raceIndex: number;
  readonly archetypeKey: string;
  readonly climateAdaptKey: string;
  readonly preferredSchool: CosmicSchoolId;
  readonly culturalAffinity: CulturalTendencyKey;
  readonly storyProtected: boolean;
  readonly power: number;
  readonly stability: number;
  readonly warExhaustion: number;
  readonly playerAffinity: number;
  readonly playerStanceCode: number;
  readonly eliminated: boolean;
  readonly rebuildingMediation: boolean;
  readonly defeatCount: number;
}

export interface CompactDiplomacyState {
  readonly prngState: number;
  readonly factionCount: number;
  readonly factions: readonly CompactFactionState[];
  readonly affinityMatrix: readonly number[];
  readonly stanceCodes: readonly number[];
  readonly lastTransitionTick: readonly number[];
}

export type ChronicleArcLayer = typeof CHRONICLE_ARC_LAYER;

export type ChronicleArcType =
  | 'faction_mediation'
  | 'climate_stabilize'
  | 'trade_revival'
  | 'nesyan_purge'
  | 'economic_relief'
  | 'frontier_truce';

export const CHRONICLE_ARC_TYPES: readonly ChronicleArcType[] = Object.freeze([
  'faction_mediation',
  'climate_stabilize',
  'trade_revival',
  'nesyan_purge',
  'economic_relief',
  'frontier_truce',
]);

export type ChronicleArcStatus = 'active' | 'waiting_story_yield' | 'completed';

export interface ChronicleArcStage {
  readonly stageIndex: number;
  readonly roleKey: string;
  readonly progress: number;
  readonly targetProgress: number;
  readonly completed: boolean;
}

export interface ChronicleArcRecord {
  readonly arcId: string;
  readonly layer: ChronicleArcLayer;
  readonly arcType: ChronicleArcType;
  readonly templateKey: string;
  readonly status: ChronicleArcStatus;
  readonly currentStageIndex: number;
  readonly stages: readonly ChronicleArcStage[];
  readonly sourceFactionId?: string;
  readonly targetFactionId?: string;
  readonly isCombatArc: boolean;
  readonly createdAtTick: number;
  readonly createdAtMs: number;
  readonly updatedAtTick: number;
}

export type ChronicleEventKey =
  | 'chronicle_climate_shift'
  | 'chronicle_faction_pact'
  | 'chronicle_faction_war'
  | 'chronicle_faction_rebellion'
  | 'chronicle_faction_truce'
  | 'chronicle_story_arc_started'
  | 'chronicle_story_arc_completed'
  | 'chronicle_nesyan_contained'
  | 'chronicle_economic_relief_issued'
  | 'chronicle_protected_rebuilding'
  | 'chronicle_faction_plan';

export const CHRONICLE_EVENT_KEYS: readonly ChronicleEventKey[] = Object.freeze([
  'chronicle_climate_shift',
  'chronicle_faction_pact',
  'chronicle_faction_war',
  'chronicle_faction_rebellion',
  'chronicle_faction_truce',
  'chronicle_story_arc_started',
  'chronicle_story_arc_completed',
  'chronicle_nesyan_contained',
  'chronicle_economic_relief_issued',
  'chronicle_protected_rebuilding',
  'chronicle_faction_plan',
]);

export interface ChronicleEntry {
  readonly entryId: string;
  readonly seq: number;
  readonly tick: number;
  readonly timestampMs: number;
  readonly eventKey: ChronicleEventKey;
  readonly actorFactionId?: string;
  readonly targetFactionId?: string;
  readonly arcId?: string;
  readonly climateId?: KoppenClimateId;
  readonly severity: number;
}

export interface CompactChronicleState {
  readonly prngState: number;
  readonly nextArcSeq: number;
  readonly nextEntrySeq: number;
  readonly activeArcs: readonly ChronicleArcRecord[];
  readonly recentArcTemplates: readonly string[];
  readonly chronicleEntries: readonly ChronicleEntry[];
}

export interface DiplomacyNarrativeSummary {
  readonly activeFactionCount: number;
  readonly protectedFactionCount: number;
  readonly warRelationRatio: number;
  readonly eliminatedProtectedCount: number;
  readonly activeArcCount: number;
  readonly activeArcIds: readonly string[];
  readonly chronicleCount: number;
  readonly storyYieldActive: boolean;
  readonly newArcsIssuedThisTick: number;
  readonly recentArcTemplatesCount: number;
}

// ---------------------------------------------------------------------------
// Pack 6-A — Living 3-Layer Fauna Ecosystem & Race Weapon Doctrine Contracts
// ---------------------------------------------------------------------------

export const FAUNA_SUB_SEED_MASK = 0x6c8e9cf5 as const;
export const WEAPON_DOCTRINE_SUB_SEED_MASK = 0xa53a9b1d as const;
export const MAX_MYTHICAL_SPECIES = 2 as const;
export const DOMESTIC_ANTI_EXTINCTION_FLOOR = 12 as const;
export const DEFAULT_WEAPON_POWER_BUDGET = 100 as const;
export const MYTHIC_WEAPON_POWER_BUDGET = 130 as const;
export const MAX_WEAPON_DOCTRINES = 6 as const;

export type FaunaLayer = 'domestic' | 'wild' | 'mythical';

export const FAUNA_LAYERS: readonly FaunaLayer[] = Object.freeze([
  'domestic',
  'wild',
  'mythical',
]);

export type FaunaBehaviorState =
  | 'grazing'
  | 'migrating'
  | 'hunting'
  | 'nesting'
  | 'dormant'
  | 'awakened'
  | 'sheltering';

export const FAUNA_BEHAVIOR_STATES: readonly FaunaBehaviorState[] = Object.freeze([
  'grazing',
  'migrating',
  'hunting',
  'nesting',
  'dormant',
  'awakened',
  'sheltering',
]);

export type MythicalState = 'dormant' | 'stirring' | 'awakened';

export const MYTHICAL_STATES: readonly MythicalState[] = Object.freeze([
  'dormant',
  'stirring',
  'awakened',
]);

export const FAUNA_DOMESTIC_SPECIES_KEYS: readonly string[] = Object.freeze([
  'fauna_domestic_wool_ram',
  'fauna_domestic_milk_aurochs',
  'fauna_domestic_pack_camel',
  'fauna_domestic_frost_yak',
  'fauna_domestic_ember_goat',
  'fauna_domestic_reed_buffalo',
]);

export const FAUNA_DOMESTIC_RESOURCE_KEYS: readonly string[] = Object.freeze([
  'resource_wool',
  'resource_milk',
  'resource_haul_capacity',
]);

export const FAUNA_WILD_PREY_KEYS: readonly string[] = Object.freeze([
  'fauna_wild_prey_steppe_gazelle',
  'fauna_wild_prey_ridge_ibex',
  'fauna_wild_prey_ash_hare',
  'fauna_wild_prey_tundra_stag',
]);

export const FAUNA_WILD_PREDATOR_KEYS: readonly string[] = Object.freeze([
  'fauna_wild_pred_canyon_wolf',
  'fauna_wild_pred_magma_jackal',
  'fauna_wild_pred_glacier_lynx',
  'fauna_wild_pred_marsh_stalker',
]);

export const FAUNA_MYTHICAL_SPECIES_KEYS: readonly string[] = Object.freeze([
  'fauna_myth_simorgh_ember',
  'fauna_myth_azhdeha_basalt',
  'fauna_myth_frost_leviathan',
  'fauna_myth_origin_stag',
  'fauna_myth_zephyr_griffin',
  'fauna_myth_prism_phoenix',
]);

export const MYTHICAL_CATALYST_KEYS: readonly string[] = Object.freeze([
  'catalyst_ember_feather',
  'catalyst_basalt_heart',
  'catalyst_frost_tear',
  'catalyst_origin_antler',
  'catalyst_zephyr_plume',
  'catalyst_prism_ash',
]);

export interface FaunaEcosystemSummary {
  readonly domesticPop: number;
  readonly domesticSpeciesKey: string;
  readonly domesticResourceKey: string;
  readonly domesticResourceYield: number;
  readonly domesticBehavior: FaunaBehaviorState;
  readonly wildPreyPop: number;
  readonly wildPredatorPop: number;
  readonly wildPreySpeciesKey: string;
  readonly wildPredatorSpeciesKey: string;
  readonly wildBehavior: FaunaBehaviorState;
  readonly mythicalCount: number;
  readonly mythicalPrimarySpeciesKey: string;
  readonly mythicalState: MythicalState;
  readonly mythicalAwakeningProgress: number;
  readonly mythicalBehavior: FaunaBehaviorState;
  readonly awakenedMythicalCount: number;
  readonly activeCatalystKey: string | null;
  readonly wildCityAttackThisTick: boolean;
  readonly mythicalCityAttackThisTick: boolean;
  readonly blockedAttacksByGuard: number;
}

export interface CompactFaunaState {
  readonly prngState: number;
  readonly domesticPop: number;
  readonly wildPreyPop: number;
  readonly wildPredatorPop: number;
  readonly domesticBehaviorCode: number;
  readonly wildBehaviorCode: number;
  readonly mythicalBehaviorCode: number;
  readonly mythicalCount: number;
  readonly myth0Awakening: number;
  readonly myth1Awakening: number;
  readonly myth0StateCode: number;
  readonly myth1StateCode: number;
  readonly myth0CatalystReady: boolean;
  readonly myth1CatalystReady: boolean;
  readonly blockedAttacksByGuard: number;
  readonly lastTick: number;
}

export type WeaponArchetypeKey =
  | 'heavy_kinetic'
  | 'precision_ranged'
  | 'dao_resonance'
  | 'volcanic_blade'
  | 'mechanical_light'
  | 'balanced_martial';

export const WEAPON_ARCHETYPE_KEYS: readonly WeaponArchetypeKey[] = Object.freeze([
  'heavy_kinetic',
  'precision_ranged',
  'dao_resonance',
  'volcanic_blade',
  'mechanical_light',
  'balanced_martial',
]);

export type WeaponMaterialKey =
  | 'mat_basalt_obsidian'
  | 'mat_tempered_bronze'
  | 'mat_compressed_alloy'
  | 'mat_feather_composite'
  | 'mat_origin_crystal'
  | 'mat_cryo_steel'
  | 'mat_mythic_catalyst_alloy';

export const WEAPON_MATERIAL_KEYS: readonly WeaponMaterialKey[] = Object.freeze([
  'mat_basalt_obsidian',
  'mat_tempered_bronze',
  'mat_compressed_alloy',
  'mat_feather_composite',
  'mat_origin_crystal',
  'mat_cryo_steel',
  'mat_mythic_catalyst_alloy',
]);

export type WeaponWeaknessKey =
  | 'weak_high_stamina_cost'
  | 'weak_wind_interference'
  | 'weak_energy_backlash'
  | 'weak_cold_brittleness'
  | 'weak_fragile_maintenance'
  | 'weak_balanced_upkeep';

export const WEAPON_WEAKNESS_KEYS: readonly WeaponWeaknessKey[] = Object.freeze([
  'weak_high_stamina_cost',
  'weak_wind_interference',
  'weak_energy_backlash',
  'weak_cold_brittleness',
  'weak_fragile_maintenance',
  'weak_balanced_upkeep',
]);

export type WorkshopType = 'smithy' | 'alchemy_lab' | 'dao_atelier' | 'arcane_loom';

export const WORKSHOP_TYPES: readonly WorkshopType[] = Object.freeze([
  'smithy',
  'alchemy_lab',
  'dao_atelier',
  'arcane_loom',
]);

export type CraftingStageKey =
  | 'fetch_ore'
  | 'smelt_furnace'
  | 'hammer_anvil'
  | 'quench_blade'
  | 'inspect_finish'
  | 'gather_reagent'
  | 'distill_essence'
  | 'infuse_crucible'
  | 'stabilize_vial'
  | 'seal_finish'
  | 'align_node'
  | 'carve_sigil'
  | 'channel_origin'
  | 'harmonize_core'
  | 'spin_filament'
  | 'weave_matrix'
  | 'imbue_catalyst'
  | 'temper_frame';

export const CRAFTING_STAGE_KEYS: readonly CraftingStageKey[] = Object.freeze([
  'fetch_ore',
  'smelt_furnace',
  'hammer_anvil',
  'quench_blade',
  'inspect_finish',
  'gather_reagent',
  'distill_essence',
  'infuse_crucible',
  'stabilize_vial',
  'seal_finish',
  'align_node',
  'carve_sigil',
  'channel_origin',
  'harmonize_core',
  'spin_filament',
  'weave_matrix',
  'imbue_catalyst',
  'temper_frame',
]);

export const WEAPON_ITEM_KEYS: readonly string[] = Object.freeze([
  'wpn_granite_maul',
  'wpn_iron_halberd',
  'wpn_zephyr_arbalest',
  'wpn_horizon_lance',
  'wpn_origin_staff',
  'wpn_dao_saber',
  'wpn_basalt_scimitar',
  'wpn_ember_glaive',
  'wpn_dune_repeater',
  'wpn_clockwork_chakram',
  'wpn_iran_shamshir',
  'wpn_composite_bow',
]);

export type WeaponTier = 'standard' | 'masterwork' | 'mythic_forged';

export interface RaceWeaponBlueprint {
  readonly doctrineId: string;
  readonly factionId: string;
  readonly raceIndex: number;
  readonly weaponKey: string;
  readonly archetypeKey: WeaponArchetypeKey;
  readonly materialKey: WeaponMaterialKey;
  readonly preferredSchool: CosmicSchoolId;
  readonly culturalAffinity: CulturalTendencyKey;
  readonly tier: WeaponTier;
  readonly mythicForged: boolean;
  readonly catalystKey: string | null;
  readonly workshopType: WorkshopType;
  readonly craftingStages: readonly CraftingStageKey[];
  readonly powerBudget: number;
  readonly damageRating: number;
  readonly rangeRating: number;
  readonly precisionRating: number;
  readonly resonanceRating: number;
  readonly totalPowerCost: number;
  readonly upkeepCost: number;
  readonly weaknessKey: WeaponWeaknessKey;
}

export interface WeaponDoctrineSummary {
  readonly activeDoctrineCount: number;
  readonly dominantArchetype: WeaponArchetypeKey;
  readonly dominantWorkshop: WorkshopType;
  readonly mythicForgedCount: number;
  readonly maxTotalPowerCost: number;
  readonly maxPowerBudget: number;
  readonly budgetCompliant: boolean;
  readonly lastCatalystKey: string | null;
}

export interface CompactWeaponDoctrineState {
  readonly prngState: number;
  readonly activeCount: number;
  readonly mythicMask: number;
  readonly evolutionVersion: number;
  readonly lastCatalystKey: string | null;
  readonly lastTick: number;
}

// ---------------------------------------------------------------------------
// Pack 6-B — Workshop Interior Micro-Simulation Contracts (Macro-to-Micro)
// ---------------------------------------------------------------------------

export const WORKSHOP_INTERIOR_SUB_SEED_MASK = 0x3b9aca07 as const;
export const WORKSHOP_FATIGUE_REST_THRESHOLD = 0.85 as const;
export const WORKSHOP_FATIGUE_RESUME_THRESHOLD = 0.25 as const;

export type WorkshopStationKey =
  | 'raw_storage'
  | 'primary_hearth'
  | 'craft_bench'
  | 'finishing_basin'
  | 'rest_stool';

export const WORKSHOP_STATION_KEYS: readonly WorkshopStationKey[] = Object.freeze([
  'raw_storage',
  'primary_hearth',
  'craft_bench',
  'finishing_basin',
  'rest_stool',
]);

export type WorkshopToolKey =
  | 'tool_hands_empty'
  | 'tool_ore_tongs'
  | 'tool_forging_hammer'
  | 'tool_quench_ladle'
  | 'tool_inspection_loupe'
  | 'tool_reagent_satchel'
  | 'tool_distill_alembic'
  | 'tool_crucible_stirrer'
  | 'tool_seal_stamp'
  | 'tool_node_compass'
  | 'tool_sigil_chisel'
  | 'tool_origin_rod'
  | 'tool_tuning_fork'
  | 'tool_filament_spindle'
  | 'tool_loom_shuttle'
  | 'tool_catalyst_brush'
  | 'tool_frame_clamp';

export const WORKSHOP_TOOL_KEYS: readonly WorkshopToolKey[] = Object.freeze([
  'tool_hands_empty',
  'tool_ore_tongs',
  'tool_forging_hammer',
  'tool_quench_ladle',
  'tool_inspection_loupe',
  'tool_reagent_satchel',
  'tool_distill_alembic',
  'tool_crucible_stirrer',
  'tool_seal_stamp',
  'tool_node_compass',
  'tool_sigil_chisel',
  'tool_origin_rod',
  'tool_tuning_fork',
  'tool_filament_spindle',
  'tool_loom_shuttle',
  'tool_catalyst_brush',
  'tool_frame_clamp',
]);

export type WorkshopWorkerStateKey =
  | 'working'
  | 'walking'
  | 'resting'
  | 'inspecting';

export const WORKSHOP_WORKER_STATE_KEYS: readonly WorkshopWorkerStateKey[] = Object.freeze([
  'working',
  'walking',
  'resting',
  'inspecting',
]);

export interface WorkshopStationPoint {
  readonly stationKey: WorkshopStationKey;
  readonly x: number;
  readonly y: number;
}

export interface WorkshopInteriorSnapshot {
  readonly workshopId: string;
  readonly buildingKind: string;
  readonly workshopType: WorkshopType;
  readonly workshopLevel: number;
  readonly doctrineId: string;
  readonly factionId: string;
  readonly raceIndex: number;
  readonly weaponKey: string;
  readonly archetypeKey: WeaponArchetypeKey;
  readonly materialKey: WeaponMaterialKey;
  readonly tier: WeaponTier;
  readonly mythicForged: boolean;
  readonly craftingStages: readonly CraftingStageKey[];
  readonly skillLevel: number;
  readonly fatigue: number;
  readonly morale: number;
  readonly posX: number;
  readonly posY: number;
  readonly currentStation: WorkshopStationKey;
  readonly targetStation: WorkshopStationKey;
  readonly currentStageIndex: number;
  readonly currentStageKey: CraftingStageKey;
  readonly stageProgress: number;
  readonly overallProgress: number;
  readonly toolInHandKey: WorkshopToolKey;
  readonly workerStateKey: WorkshopWorkerStateKey;
  readonly isResting: boolean;
  readonly completedItemsCount: number;
  readonly stations: readonly WorkshopStationPoint[];
}

export interface WorkshopExitSummary {
  readonly workshopId: string | null;
  readonly completedItemsCount: number;
  readonly finalStageIndex: number;
  readonly finalOverallProgress: number;
}


