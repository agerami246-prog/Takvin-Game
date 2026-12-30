/**
 * TakvinGenesisAI (v1 MVP) — Core Offline Autonomous Strategy & World AI Engine
 * Pure TypeScript, SSR-safe, zero eval, zero WebGL/DOM requirements.
 */

import {
  createDirectorDecisionOut,
  createStorytellerRuntimeBuffer,
  evaluateDirectorDecisionInto,
  type DirectorDecisionOut,
  type StorytellerRuntimeBuffer,
} from './emergentStorytellerEngine';
import { DIRECTOR_UTILITY_EVENT_CODES } from '../coreGameplayDirectorTypes';
import { translateNarrativeEventFa } from './takvinAiNarrativeDictionary';
import { SafeBehaviorVm } from './behaviorVm';
import { DevTraceRingBuffer, type DevTraceEventInput } from './devTraceRingBuffer';
import { DynamicChronicleEngine } from './dynamicChronicleEngine';
import {
  EcosystemMetabolismEngine,
  MAX_CLIMATE_DELTA_CELLS,
} from './ecosystemMetabolismEngine';
import { verifyDirectiveEd25519 } from './ed25519DirectiveCrypto';
import { FactionDiplomacyEngine } from './factionDiplomacyEngine';
import {
  FAUNA_CADENCE_NORMAL_TICKS,
  LivingFaunaEcosystemEngine,
} from './livingFaunaEcosystemEngine';
import { sanitizeClimateId } from './koppenClimateEngine';
import {
  RaceWeaponDoctrineEngine,
  WEAPON_DOCTRINE_CADENCE_NORMAL_TICKS,
} from './raceWeaponDoctrineEngine';
import {
  buildGoapProposalHint,
  mapFactionSummaryToGoapWorldState,
  planFactionGoapStrategy,
  type GoapPlanResult,
} from './takvinGoapPlanner';
import {
  WorkshopInteriorAiEngine,
  mapBuildingToWorkshopType,
} from './workshopInteriorAiEngine';
import {
  IRAN_SHAHR_PLANET_ID,
  IRAN_SHAHR_PLANET_INDEX,
  IRAN_SHAHR_PHYSICS_PROFILE,
  TOTAL_PLANETS,
  generatePlanetBlueprint,
  sanitizePhysicsProfile,
  type PlanetaryPhysicsProfile,
} from './planetaryPhysicsAndWorldFactory';
import {
  DeterministicPrng,
  buildAiBrainStorageKey,
  clampFinite,
  computeBrainChecksum,
  deriveBrainSeed,
  sanitizeNonNegativeInt,
  verifyDirectiveSignature,
} from './prngAndSecurity';
import { HAZARD_BATCH_STRIDE, type HazardsBatchSyncResult } from './takvinAiWorkerProtocol';
import { syncTerrainHazardToGrid } from './takvinWorldAdapter';
import {
  AI_BRAIN_STORAGE_PREFIX,
  AI_BRAIN_VERSION,
  COSMIC_SCHOOL_LABELS_FA,
  MAX_AGENTS_LOD,
  MAX_PROCESSED_DIRECTIVES,
  META_PROFILE_DIM,
  SPATIAL_BUFFER_LEN,
  SPATIAL_CHANNELS,
  SPATIAL_GRID_SIZE,
  getCounterSchool,
  sanitizeCosmicSchoolId,
  type AiActionProposal,
  type AiDirective,
  type AiDirectiveType,
  type AiRollbackSnapshot,
  type BrainMigrationResult,
  type ClimateDeltaCell,
  type CosmicSchoolId,
  type CulturalMemoryState,
  type CulturalTendencyKey,
  type DeserializeErrorCode,
  type DevInspectorSnapshot,
  type DevTraceEvent,
  type DiplomacyNarrativeSummary,
  type DirectiveApplyResult,
  type DiplomaticEventType,
  type FactionSummary,
  type FastForwardResult,
  type FaunaEcosystemSummary,
  type KoppenClimateId,
  type PlanetTelemetrySnapshot,
  type SensoryFeedbackSignal,
  type SerializedAiBrain,
  type ThermalTier,
  type WeaponDoctrineSummary,
  type WhitelistedAiAction,
  type WorkshopExitSummary,
  type WorkshopInteriorSnapshot,
} from './types';

export const START_CALM_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const CRISIS_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MAX_CRISES_PER_24H = 4;
export const MIN_CRISIS_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours
export const BALANCED_CRISIS_INTERVAL_MS = 12 * 60 * 60 * 1000 + 30 * 60 * 1000; // 12.5 hours (<= 2/24h)
export const PEACEFUL_CRISIS_INTERVAL_MS = 16 * 60 * 60 * 1000; // 16 hours
export const CRISIS_PRESSURE_THRESHOLD = 0.34;
export const ADVISOR_REPORT_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes
export const PACT_PROPOSAL_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
export const CITY_BUILDING_PROPOSAL_COOLDOWN_MS = 8 * 60 * 1000; // 8 minutes
export const CITY_JOB_PROPOSAL_COOLDOWN_MS = 6 * 60 * 1000; // 6 minutes
export const SOFT_LOCK_ECONOMY_THRESHOLD = 0.25;
export const OFFLINE_FAST_FORWARD_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_OFFLINE_ELAPSED_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const FAST_FORWARD_TIME_BUDGET_MS = 35; // Guarantees strictly < 50ms
export const MAX_FAST_FORWARD_STEPS = 48;
export const TARGET_PACT_CITIES = 50;
export const DIPLOMACY_CADENCE_NORMAL_TICKS = 3 as const;
export const CHRONICLE_CADENCE_NORMAL_TICKS = 4 as const;

const ALLOWED_DIRECTIVE_TYPES: ReadonlySet<string> = new Set<AiDirectiveType>([
  'SET_BIAS',
  'SHIFT_EVOLUTION_RATE',
  'PAUSE_EVOLUTION',
  'KILL_SWITCH',
  'RESET_GENOME',
]);

export interface TakvinAiInitOptions {
  readonly saveId: string;
  readonly realmId: string;
  readonly seed?: number;
  readonly createdAtMs?: number;
}

export interface DeserializeAiBrainResult {
  readonly ok: boolean;
  readonly brain: TakvinGenesisAI | null;
  readonly error?: DeserializeErrorCode;
  readonly migrated?: boolean;
}

export interface SignedDirectiveOptions {
  readonly allowLocalGm?: boolean;
  readonly expectedRealmId?: string;
}

interface ThermalBudget {
  readonly activeAgents: number;
  readonly evolutionEveryTicks: number;
  readonly diffusionEveryTicks: number;
  readonly degradationFactor: number;
}

const THERMAL_BUDGETS: Readonly<Record<ThermalTier, ThermalBudget>> = Object.freeze({
  cool: Object.freeze({
    activeAgents: MAX_AGENTS_LOD,
    evolutionEveryTicks: 20,
    diffusionEveryTicks: 2,
    degradationFactor: 1.0,
  }),
  warm: Object.freeze({
    activeAgents: 40,
    evolutionEveryTicks: 40,
    diffusionEveryTicks: 4,
    degradationFactor: 0.625,
  }),
  hot: Object.freeze({
    activeAgents: 16,
    evolutionEveryTicks: 120,
    diffusionEveryTicks: 16,
    degradationFactor: 0.25,
  }),
});

function nowPerformanceMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function sanitizeThermalTier(value: unknown): ThermalTier {
  if (value === 'cool' || value === 'warm' || value === 'hot') return value;
  return 'cool';
}

function sanitizeBiasVector(raw: unknown): [number, number, number, number] {
  if (!Array.isArray(raw)) return [0, 0, 0, 0];
  return [
    clampFinite(raw[0], -1, 1, 0),
    clampFinite(raw[1], -1, 1, 0),
    clampFinite(raw[2], -1, 1, 0),
    clampFinite(raw[3], -1, 1, 0),
  ];
}

function roundArray3(arr: Float32Array): number[] {
  const out = new Array<number>(arr.length);
  for (let i = 0; i < arr.length; i += 1) {
    out[i] = Math.round(clampFinite(arr[i], -100, 100, 0) * 1000) / 1000;
  }
  return out;
}

function sanitizeCulturalMemory(raw: unknown): CulturalMemoryState {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const desert_engineering = clampFinite(rec.desert_engineering, 0, 1, 0.2);
  const maritime_trade = clampFinite(rec.maritime_trade, 0, 1, 0.2);
  const alpine_resilience = clampFinite(rec.alpine_resilience, 0, 1, 0.2);
  const volcanic_forging = clampFinite(rec.volcanic_forging, 0, 1, 0.15);
  const origin_mysticism = clampFinite(rec.origin_mysticism, 0, 1, 0.15);

  const pairs: readonly [CulturalTendencyKey, number][] = [
    ['desert_engineering', desert_engineering],
    ['maritime_trade', maritime_trade],
    ['alpine_resilience', alpine_resilience],
    ['volcanic_forging', volcanic_forging],
    ['origin_mysticism', origin_mysticism],
  ];
  let dominantTendency: CulturalTendencyKey = 'maritime_trade';
  let bestVal = -1;
  for (let i = 0; i < pairs.length; i += 1) {
    if (pairs[i][1] > bestVal) {
      bestVal = pairs[i][1];
      dominantTendency = pairs[i][0];
    }
  }

  return {
    desert_engineering,
    maritime_trade,
    alpine_resilience,
    volcanic_forging,
    origin_mysticism,
    generationCount: sanitizeNonNegativeInt(rec.generationCount, 1_000_000, 1),
    survivedCrisesCount: sanitizeNonNegativeInt(rec.survivedCrisesCount, 1_000_000, 0),
    dominantTendency,
  };
}

function sanitizeClimateDeltaCells(raw: unknown): ClimateDeltaCell[] {
  if (!Array.isArray(raw)) return [];
  const out: ClimateDeltaCell[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_CLIMATE_DELTA_CELLS; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const idx = sanitizeNonNegativeInt(rec.idx, 1023, -1);
    if (idx < 0 || idx >= 1024) continue;
    out.push({
      idx,
      climateId: sanitizeClimateId(rec.climateId, 7),
    });
  }
  return out;
}

function resolvePlanetConfigForRealm(
  realmId: string,
  seed: number,
): {
  readonly physics: PlanetaryPhysicsProfile;
  readonly axialTiltFactor: number;
  readonly isIranShahr: boolean;
} {
  const normalized = realmId.trim().toLowerCase();
  if (
    normalized === IRAN_SHAHR_PLANET_ID ||
    normalized === 'iran_shahr' ||
    normalized === 'home'
  ) {
    return {
      physics: IRAN_SHAHR_PHYSICS_PROFILE,
      axialTiltFactor: 0.48,
      isIranShahr: true,
    };
  }
  const match = /^seed_(\d+)$/.exec(normalized);
  if (match) {
    const idx = sanitizeNonNegativeInt(Number(match[1]), TOTAL_PLANETS - 1, IRAN_SHAHR_PLANET_INDEX);
    const bp = generatePlanetBlueprint(idx, seed);
    return {
      physics: bp.physics,
      axialTiltFactor: bp.axialTiltFactor,
      isIranShahr: bp.isIranShahr,
    };
  }
  const fallbackBp = generatePlanetBlueprint(seed % TOTAL_PLANETS, seed);
  return {
    physics: fallbackBp.physics,
    axialTiltFactor: fallbackBp.axialTiltFactor,
    isIranShahr: fallbackBp.isIranShahr,
  };
}

/**
 * Migrates legacy or partial serialized AI brain states to `AI_BRAIN_VERSION = 1`.
 * Preserves valid fields, sanitizes non-finite values, and seals checksum ONLY
 * when upgrading from an older version (< AI_BRAIN_VERSION).
 */
export function migrateAiBrainState(
  raw: unknown,
  defaults?: { saveId?: string; realmId?: string; seed?: number },
): BrainMigrationResult {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawVersion =
    typeof obj.version === 'number' && Number.isFinite(obj.version)
      ? Math.max(0, Math.floor(obj.version))
      : 0;

  const saveId =
    typeof obj.saveId === 'string' && obj.saveId.trim().length > 0
      ? obj.saveId.trim()
      : defaults?.saveId?.trim() || 'default';
  const realmId =
    typeof obj.realmId === 'string' && obj.realmId.trim().length > 0
      ? obj.realmId.trim()
      : defaults?.realmId?.trim() || 'home';
  const seed = sanitizeNonNegativeInt(
    obj.seed,
    0xffffffff,
    defaults?.seed ?? deriveBrainSeed(saveId, realmId),
  );

  // If already at current version, return structurally sanitized copy WITHOUT
  // overwriting its original checksum (so tamper detection remains intact).
  if (rawVersion === AI_BRAIN_VERSION) {
    const existing = obj as unknown as SerializedAiBrain;
    return {
      migrated: false,
      fromVersion: rawVersion,
      toVersion: AI_BRAIN_VERSION,
      brain: existing,
    };
  }

  const prng = new DeterministicPrng(seed);
  const defaultVm = new SafeBehaviorVm(prng);

  const metaProfile = new Array<number>(META_PROFILE_DIM);
  const rawMeta = Array.isArray(obj.metaProfile) ? obj.metaProfile : [];
  for (let i = 0; i < META_PROFILE_DIM; i += 1) {
    metaProfile[i] = Math.round(clampFinite(rawMeta[i], 0, 1, 0.5) * 1000) / 1000;
  }

  const spatialMap = new Array<number>(SPATIAL_BUFFER_LEN);
  const rawSpatial = Array.isArray(obj.spatialMap) ? obj.spatialMap : [];
  for (let i = 0; i < SPATIAL_BUFFER_LEN; i += 1) {
    spatialMap[i] = Math.round(clampFinite(rawSpatial[i], 0, 1, 0) * 1000) / 1000;
  }

  if (obj.vmState && typeof obj.vmState === 'object') {
    defaultVm.importState(obj.vmState as SerializedAiBrain['vmState'], prng);
  }

  const rawCrises = Array.isArray(obj.crisisTimestampsMs) ? obj.crisisTimestampsMs : [];
  const crisisTimestampsMs: number[] = [];
  for (let i = 0; i < rawCrises.length && crisisTimestampsMs.length < 16; i += 1) {
    const ts = rawCrises[i];
    if (typeof ts === 'number' && Number.isFinite(ts) && ts >= 0) {
      crisisTimestampsMs.push(Math.floor(ts));
    }
  }

  const rawProcessed = Array.isArray(obj.processedDirectiveIds) ? obj.processedDirectiveIds : [];
  const processedDirectiveIds: string[] = [];
  for (let i = 0; i < rawProcessed.length && processedDirectiveIds.length < MAX_PROCESSED_DIRECTIVES; i += 1) {
    if (typeof rawProcessed[i] === 'string' && rawProcessed[i].length > 0) {
      processedDirectiveIds.push(rawProcessed[i]);
    }
  }

  const payloadWithoutChecksum: Omit<SerializedAiBrain, 'checksum'> = {
    version: AI_BRAIN_VERSION,
    schemaVersion: 2,
    saveId,
    realmId,
    seed,
    prngState: sanitizeNonNegativeInt(obj.prngState, 0xffffffff, prng.getState()),
    createdAtMs: sanitizeNonNegativeInt(obj.createdAtMs, Number.MAX_SAFE_INTEGER, 0),
    lastTickAtMs: sanitizeNonNegativeInt(obj.lastTickAtMs, Number.MAX_SAFE_INTEGER, 0),
    totalTicks: sanitizeNonNegativeInt(obj.totalTicks, Number.MAX_SAFE_INTEGER, 0),
    activePlayMs: sanitizeNonNegativeInt(obj.activePlayMs, Number.MAX_SAFE_INTEGER, 0),
    metaProfile,
    spatialMap,
    vmState: defaultVm.exportState(),
    nesyanSchool: sanitizeCosmicSchoolId(obj.nesyanSchool, 0),
    nesyanAdaptationScore: clampFinite(obj.nesyanAdaptationScore, 0, 1, 0),
    evolutionRate: clampFinite(obj.evolutionRate, 0, 3, 1),
    evolutionPaused: Boolean(obj.evolutionPaused),
    killSwitchActive: Boolean(obj.killSwitchActive),
    biasVector: sanitizeBiasVector(obj.biasVector),
    crisisTimestampsMs,
    lastCrisisAtMs: sanitizeNonNegativeInt(obj.lastCrisisAtMs, Number.MAX_SAFE_INTEGER, 0),
    lastAdvisorReportAtMs: sanitizeNonNegativeInt(
      obj.lastAdvisorReportAtMs,
      Number.MAX_SAFE_INTEGER,
      0,
    ),
    lastPactProposalAtMs: sanitizeNonNegativeInt(
      obj.lastPactProposalAtMs,
      Number.MAX_SAFE_INTEGER,
      0,
    ),
    processedDirectiveIds,
    rollbackSnapshot: null,
    culturalMemory: sanitizeCulturalMemory(obj.culturalMemory),
    climateDeltaCells: sanitizeClimateDeltaCells(obj.climateDeltaCells),
  };

  const checksum = computeBrainChecksum(payloadWithoutChecksum);
  return {
    migrated: true,
    fromVersion: rawVersion,
    toVersion: AI_BRAIN_VERSION,
    brain: {
      ...payloadWithoutChecksum,
      checksum,
    },
  };
}

export class TakvinGenesisAI {
  public readonly saveId: string;
  public readonly realmId: string;
  public readonly seed: number;

  private readonly prng: DeterministicPrng;
  private readonly vm: SafeBehaviorVm;
  private readonly ecosystem: EcosystemMetabolismEngine;
  private readonly diplomacy: FactionDiplomacyEngine;
  private readonly chronicle: DynamicChronicleEngine;
  private readonly fauna: LivingFaunaEcosystemEngine;
  private readonly weaponDoctrine: RaceWeaponDoctrineEngine;
  private readonly workshopInterior: WorkshopInteriorAiEngine;
  private cachedFactionSummaries: readonly FactionSummary[];
  private readonly basePlanetPhysics: PlanetaryPhysicsProfile;
  private readonly metaProfile = new Float32Array(META_PROFILE_DIM);
  private readonly spatialMap = new Float32Array(SPATIAL_BUFFER_LEN);
  private readonly biasVector = new Float32Array(4);
  private readonly avgSchoolScratch = new Float32Array(4);

  private createdAtMs: number;
  private lastTickAtMs: number;
  private totalTicks = 0;
  private activePlayMs = 0;

  private nesyanSchool: CosmicSchoolId = 0;
  private nesyanAdaptationScore = 0;
  private evolutionRate = 1.0;
  private evolutionPaused = false;
  private killSwitchActive = false;

  private crisisTimestampsMs: number[] = [];
  private lastCrisisAtMs = 0;
  private lastAdvisorReportAtMs = 0;
  private lastPactProposalAtMs = 0;
  private lastBuildingProposalAtMs = 0;
  private lastJobProposalAtMs = 0;

  private processedDirectiveIds: string[] = [];
  private processedDirectiveSet: Set<string> = new Set();
  private rollbackSnapshot: AiRollbackSnapshot | null = null;

  private lastThermalTier: ThermalTier = 'cool';
  private lastAction: WhitelistedAiAction = 'NO_OP';
  private readonly narrativeStorytellerBuffer: StorytellerRuntimeBuffer =
    createStorytellerRuntimeBuffer();
  private readonly narrativeDecisionScratch: DirectorDecisionOut =
    createDirectorDecisionOut();
  private lastNarrativeEventKey: string = 'NONE';
  private lastNarrativeMessageFa: string = '';
  private lastCrisisPressure = 0;

  // Strictly Dev-Only runtime diagnostics (NEVER serialized in schemaVersion 2)
  private devTraceEnabled = false;
  private devTraceBuffer: DevTraceRingBuffer | null = null;
  private lastTickDurationMs = 0;
  private lastWorkshopCompletedCount = 0;

  // v1.1 Bounded GOAP faction plans (in-memory only; ZERO mutation to core PRNG or schemaVersion 2 checksum)
  private readonly factionGoapPlans = new Map<string, GoapPlanResult>();
  private latestActiveGoapPlan: GoapPlanResult | null = null;
  private goapRotateIdx = 0;
  private lastGoapChronicleTick = -100;

  constructor(options: TakvinAiInitOptions) {
    this.saveId = options.saveId?.trim() || 'default';
    this.realmId = options.realmId?.trim() || 'home';
    this.seed =
      options.seed !== undefined && Number.isFinite(options.seed)
        ? Math.floor(options.seed) >>> 0
        : deriveBrainSeed(this.saveId, this.realmId);

    this.prng = new DeterministicPrng(this.seed);
    this.vm = new SafeBehaviorVm(this.prng);

    const planetCfg = resolvePlanetConfigForRealm(this.realmId, this.seed);
    this.basePlanetPhysics = planetCfg.physics;
    this.ecosystem = new EcosystemMetabolismEngine({
      seed: this.seed,
      physics: planetCfg.physics,
      axialTiltFactor: planetCfg.axialTiltFactor,
      isIranShahr: planetCfg.isIranShahr,
    });
    // Phase 5: isolated Sub-Seed PRNG engines (ZERO consumption from this.prng)
    this.diplomacy = new FactionDiplomacyEngine({
      seed: this.seed,
      realmId: this.realmId,
      isIranShahr: planetCfg.isIranShahr,
      physics: planetCfg.physics,
      dominantClimateId: this.ecosystem.getDominantClimateId(),
    });
    this.chronicle = new DynamicChronicleEngine({
      seed: this.seed,
      realmId: this.realmId,
      initialClimateId: this.ecosystem.getDominantClimateId(),
    });
    // Pack 6-A: isolated Sub-Seed PRNG engines (ZERO consumption from this.prng)
    this.cachedFactionSummaries = this.diplomacy.getFactionSummaries();
    this.fauna = new LivingFaunaEcosystemEngine({
      seed: this.seed,
      realmId: this.realmId,
      physics: planetCfg.physics,
      dominantClimateId: this.ecosystem.getDominantClimateId(),
      isIranShahr: planetCfg.isIranShahr,
    });
    this.weaponDoctrine = new RaceWeaponDoctrineEngine({
      seed: this.seed,
      realmId: this.realmId,
      physics: planetCfg.physics,
      dominantClimateId: this.ecosystem.getDominantClimateId(),
      factions: this.cachedFactionSummaries,
    });
    // Pack 6-B: lazy Macro-to-Micro workshop interior engine (ZERO PRNG consumption on core)
    this.workshopInterior = new WorkshopInteriorAiEngine({
      seed: this.seed,
      realmId: this.realmId,
    });

    const initNow = sanitizeNonNegativeInt(options.createdAtMs, Number.MAX_SAFE_INTEGER, 0);
    this.createdAtMs = initNow;
    this.lastTickAtMs = initNow;

    for (let i = 0; i < META_PROFILE_DIM; i += 1) {
      this.metaProfile[i] = 0.5;
    }
    this.nesyanSchool = sanitizeCosmicSchoolId(this.prng.nextInt(0, 4), 0);
  }

  public getStorageKey(): string {
    return buildAiBrainStorageKey(this.saveId, this.realmId);
  }

  public isKillSwitchActive(): boolean {
    return this.killSwitchActive;
  }

  public getNarrativeTensionIndex(): number {
    return this.narrativeStorytellerBuffer.tensionIndex;
  }

  public getNarrativeEventKey(): string {
    return this.lastNarrativeEventKey;
  }

  public getNarrativeLinkedMemoryTargetId(): number {
    return this.narrativeStorytellerBuffer.linkedMemoryTargetId;
  }

  public getNarrativeMessageFa(): string {
    return this.lastNarrativeMessageFa;
  }

  public getLastTickAtMs(): number {
    return this.lastTickAtMs;
  }

  public getNesyanSchool(): CosmicSchoolId {
    return this.nesyanSchool;
  }

  public getDominantClimateId(): KoppenClimateId {
    return this.ecosystem.getDominantClimateId();
  }

  public getSensorySignal(): SensoryFeedbackSignal {
    return this.ecosystem.getSensorySignal();
  }

  public getCulturalMemory(): CulturalMemoryState {
    return this.ecosystem.getCulturalMemory();
  }

  public getEcosystemEngine(): EcosystemMetabolismEngine {
    return this.ecosystem;
  }

  public getDiplomacyEngine(): FactionDiplomacyEngine {
    return this.diplomacy;
  }

  public getChronicleEngine(): DynamicChronicleEngine {
    return this.chronicle;
  }

  public getFaunaEngine(): LivingFaunaEcosystemEngine {
    return this.fauna;
  }

  public getWeaponDoctrineEngine(): RaceWeaponDoctrineEngine {
    return this.weaponDoctrine;
  }

  public getFaunaSummary(): FaunaEcosystemSummary {
    return this.fauna.getSummary();
  }

  public getWeaponDoctrineSummary(): WeaponDoctrineSummary {
    return this.weaponDoctrine.getSummary();
  }

  public getWorkshopInteriorEngine(): WorkshopInteriorAiEngine {
    return this.workshopInterior;
  }

  /**
   * Returns latest bounded GOAP multi-step plans computed for active factions (read-only snapshot).
   */
  public getFactionGoapPlans(): readonly GoapPlanResult[] {
    return Array.from(this.factionGoapPlans.values());
  }

  public getLatestGoapPlan(): GoapPlanResult | null {
    return this.latestActiveGoapPlan;
  }

  public setDevTraceEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.devTraceEnabled === next) return;
    this.devTraceEnabled = next;
    if (next) {
      if (!this.devTraceBuffer) {
        this.devTraceBuffer = new DevTraceRingBuffer();
      }
    } else {
      this.devTraceBuffer?.clear();
      this.devTraceBuffer = null;
    }
  }

  public isDevTraceEnabled(): boolean {
    return this.devTraceEnabled;
  }

  public clearDevTrace(): void {
    this.devTraceBuffer?.clear();
  }

  public getDevTraceSnapshot(): readonly DevTraceEvent[] | undefined {
    if (!this.devTraceEnabled || !this.devTraceBuffer) return undefined;
    return this.devTraceBuffer.getOrderedSnapshot();
  }

  public getLastTickDurationMs(): number {
    return this.lastTickDurationMs;
  }

  private recordDevTrace(event: DevTraceEventInput): void {
    if (!this.devTraceEnabled || !this.devTraceBuffer) return;
    this.devTraceBuffer.push(event);
  }

  /**
   * Enters a specific workshop for Macro-to-Micro interior simulation.
   * Connects directly to `RaceWeaponDoctrineEngine.getBlueprintsForWorkshop`.
   */
  public enterWorkshop(
    workshopId: string,
    buildingKind: string,
    workshopLevel: number = 1,
  ): WorkshopInteriorSnapshot {
    const wsType = mapBuildingToWorkshopType(buildingKind);
    const blueprints = this.weaponDoctrine.getBlueprintsForWorkshop(wsType);
    const snap = this.workshopInterior.enterWorkshop(
      workshopId,
      buildingKind,
      workshopLevel,
      blueprints,
    );
    this.lastWorkshopCompletedCount = snap.completedItemsCount;
    this.recordDevTrace({
      category: 'workshop',
      eventKey: 'workshop_entered',
      reasonKey: 'player_workshop_focus',
      tickIndex: this.totalTicks,
      timestampMs: this.lastTickAtMs,
      numericMeta: { workshopLevel: snap.workshopLevel },
    });
    return snap;
  }

  /**
   * Exits the currently focused workshop and restores zero-overhead macro mode.
   */
  public exitWorkshop(): WorkshopExitSummary {
    const summary = this.workshopInterior.exitWorkshop();
    if (summary.workshopId !== null) {
      this.recordDevTrace({
        category: 'workshop',
        eventKey: 'workshop_exited',
        reasonKey: 'player_workshop_close',
        tickIndex: this.totalTicks,
        timestampMs: this.lastTickAtMs,
        numericMeta: { completedItems: summary.completedItemsCount },
      });
    }
    this.lastWorkshopCompletedCount = 0;
    return summary;
  }

  /**
   * Returns live interior snapshot ONLY while inside a workshop (`undefined` otherwise).
   */
  public getWorkshopInteriorSnapshot(): WorkshopInteriorSnapshot | undefined {
    return this.workshopInterior.getSnapshot();
  }

  public getDiplomacyNarrativeSummary(): DiplomacyNarrativeSummary {
    return {
      activeFactionCount: this.diplomacy.getActiveFactionCount(),
      protectedFactionCount: this.diplomacy.getProtectedFactionCount(),
      warRelationRatio: this.diplomacy.getWarRelationRatio(),
      eliminatedProtectedCount: this.diplomacy.getEliminatedProtectedCount(),
      activeArcCount: this.chronicle.getActiveArcCount(),
      activeArcIds: this.chronicle.getActiveArcIds(),
      chronicleCount: this.chronicle.getChronicleCount(),
      storyYieldActive: this.chronicle.isStoryYieldActive(),
      newArcsIssuedThisTick: this.chronicle.getLastNewArcsIssued(),
      recentArcTemplatesCount: this.chronicle.getRecentArcTemplates().length,
    };
  }

  /** In-memory diagnostic scalar of the latest calibrated crisis pressure [0..1]. Not serialized. */
  public getLastCrisisPressure(): number {
    return this.lastCrisisPressure;
  }

  /**
   * Main logical tick. MUST be called on a lightweight timer (e.g. 1000ms),
   * NEVER inside Three.js `useFrame`.
   */
  public tick(snapshot: PlanetTelemetrySnapshot): AiActionProposal {
    const perfStart = this.devTraceEnabled ? nowPerformanceMs() : 0;
    const nowMs = sanitizeNonNegativeInt(snapshot?.nowMs, Number.MAX_SAFE_INTEGER, Date.now());
    const thermalTier = sanitizeThermalTier(snapshot?.thermalTier);
    this.lastThermalTier = thermalTier;

    if (this.killSwitchActive) {
      this.lastAction = 'NO_OP';
      return {
        action: 'NO_OP',
        timestampMs: nowMs,
        messageFa: '',
      };
    }

    if (snapshot?.isPaused) {
      this.lastTickAtMs = Math.max(this.lastTickAtMs, nowMs);
      this.lastAction = 'NO_OP';
      return {
        action: 'NO_OP',
        timestampMs: nowMs,
        messageFa: '',
      };
    }

    const econ = clampFinite(snapshot?.economyHealth, 0, 1, 0.5);
    const happy = clampFinite(snapshot?.happiness, 0, 1, 0.5);
    const sec = clampFinite(snapshot?.security, 0, 1, 0.5);
    const pop = clampFinite(snapshot?.population, 0, 10_000_000, 0);
    const wars = sanitizeNonNegativeInt(snapshot?.warCount, 500, 0);
    const allies = sanitizeNonNegativeInt(snapshot?.alliedCount, 500, 0);
    const trades = sanitizeNonNegativeInt(snapshot?.tradeCount, 500, 0);
    const cities = sanitizeNonNegativeInt(snapshot?.cityCount, 500, 1);
    const unlockLayer = sanitizeNonNegativeInt(snapshot?.unlockLayer, 100, 0);
    const dominantSchool = sanitizeCosmicSchoolId(snapshot?.dominantPlayerSchool, 0);

    // Track active play delta safely (clamped to max 10s per single tick)
    const rawDeltaMs = this.lastTickAtMs > 0 ? Math.max(0, nowMs - this.lastTickAtMs) : 1000;
    const stepDeltaMs = this.lastTickAtMs > 0 ? Math.min(rawDeltaMs, 10_000) : 1000;
    if (this.createdAtMs === 0) {
      this.createdAtMs = nowMs;
    }
    this.lastTickAtMs = Math.max(this.lastTickAtMs, nowMs);
    this.activePlayMs += stepDeltaMs;
    this.totalTicks += 1;

    const dtSec = clampFinite(stepDeltaMs / 1000, 0.05, 10, 1);
    const budget = THERMAL_BUDGETS[thermalTier];
    const threatLevel = clampFinite(wars * 0.14 + (1 - sec) * 0.55 + (1 - econ) * 0.2, 0, 1, 0.1);

    // 1. Update 16D player style metaProfile (EMA)
    this.updateMetaProfile(
      econ,
      happy,
      sec,
      pop,
      wars,
      allies,
      trades,
      cities,
      dominantSchool,
      snapshot?.schoolScores,
      unlockLayer,
    );

    // 2. Step zero-allocation SoA Behavior VM with thermal LOD count
    this.vm.stepZeroAlloc(dtSec, econ, threatLevel, budget.activeAgents);

    // 3. Update 32×32×4 spatial perception map (throttled when warm/hot)
    this.applySpatialUpdates(snapshot?.spatialUpdates, budget.activeAgents, econ, threatLevel);
    if (this.totalTicks % budget.diffusionEveryTicks === 0) {
      this.diffuseSpatialMapZeroAlloc(thermalTier === 'hot' ? 0.04 : 0.08);
    }

    // 4. Evolution cycle governed by evolutionRate, pause flag, and thermal tier
    const effectiveInterval = Math.max(
      1,
      Math.round(
        budget.evolutionEveryTicks /
          clampFinite(this.evolutionRate, 0.05, 3, 1),
      ),
    );
    if (
      !this.evolutionPaused &&
      this.evolutionRate > 0 &&
      this.totalTicks % effectiveInterval === 0
    ) {
      const targetSchool = unlockLayer >= 2 ? getCounterSchool(dominantSchool) : undefined;
      const prevGen = this.devTraceEnabled ? this.vm.getGeneration() : 0;
      this.vm.evolveGeneration(this.prng, {
        elitismCount: 8,
        mutationRate: thermalTier === 'hot' ? 0.12 : 0.18,
        minDiversityTarget: 0.35,
        targetSchoolIndex: targetSchool,
      });
      if (this.devTraceEnabled && this.vm.getGeneration() !== prevGen) {
        this.recordDevTrace({
          category: 'core_crisis',
          eventKey: 'generation_evolved',
          reasonKey: 'vm_evolution_cycle',
          tickIndex: this.totalTicks,
          timestampMs: nowMs,
          numericMeta: {
            generation: this.vm.getGeneration(),
            diversity: this.vm.getDiversityScore(),
          },
        });
      }
    }

    // 5. Update Nesyan adaptation score (unlockLayer >= 2)
    if (unlockLayer >= 2) {
      const counterSchool = getCounterSchool(dominantSchool);
      if (this.nesyanSchool !== counterSchool) {
        const biasBoost = clampFinite(this.biasVector[counterSchool] * 0.03, -0.02, 0.06, 0);
        const thermalScale = thermalTier === 'hot' ? 0.4 : thermalTier === 'warm' ? 0.75 : 1.0;
        this.nesyanAdaptationScore = clampFinite(
          this.nesyanAdaptationScore + (0.08 + biasBoost) * thermalScale,
          0,
          1,
          0,
        );
      } else {
        this.nesyanAdaptationScore = clampFinite(this.nesyanAdaptationScore * 0.96, 0, 1, 0);
      }
    }

    // 5b. Step ecosystem metabolism, generational cultural memory & smoothed sensory signal
    const overridePhysics =
      snapshot?.surfaceTempC !== undefined ||
      snapshot?.originEnergyDensity !== undefined ||
      snapshot?.tectonicStability !== undefined ||
      snapshot?.atmosphereDensity !== undefined
        ? sanitizePhysicsProfile({
            ...this.basePlanetPhysics,
            ...(snapshot.surfaceTempC !== undefined ? { surfaceTempC: snapshot.surfaceTempC } : {}),
            ...(snapshot.originEnergyDensity !== undefined
              ? { originEnergyDensity: snapshot.originEnergyDensity }
              : {}),
            ...(snapshot.tectonicStability !== undefined
              ? { tectonicStability: snapshot.tectonicStability }
              : {}),
            ...(snapshot.atmosphereDensity !== undefined
              ? { atmosphereDensity: snapshot.atmosphereDensity }
              : {}),
          })
        : undefined;

    const prevClimateId = this.devTraceEnabled ? this.ecosystem.getDominantClimateId() : 0;
    this.ecosystem.stepZeroAlloc({
      dtSec,
      thermalTier,
      threatLevel,
      nesyanAdaptationScore: this.nesyanAdaptationScore,
      economyHealth: econ,
      tradeCount: trades,
      cityCount: cities,
      physics: overridePhysics,
      axialTiltFactor: snapshot?.axialTiltFactor,
    });
    if (this.devTraceEnabled) {
      const nextClimateId = this.ecosystem.getDominantClimateId();
      if (nextClimateId !== prevClimateId) {
        this.recordDevTrace({
          category: 'climate',
          eventKey: 'climate_shifted',
          reasonKey: 'ecosystem_drift',
          tickIndex: this.totalTicks,
          timestampMs: nowMs,
          numericMeta: {
            fromClimateId: prevClimateId,
            toClimateId: nextClimateId,
          },
        });
      }
    }

    // 5c. Phase 5 — Staggered Cadence for Faction Diplomacy (3t / 6t hot) & Dynamic Chronicle (4t / 8t hot)
    const mainStoryBeatActive = Boolean(snapshot?.mainStoryBeatActive);
    const diplomacyEvery = thermalTier === 'hot'
      ? DIPLOMACY_CADENCE_NORMAL_TICKS * 2
      : DIPLOMACY_CADENCE_NORMAL_TICKS;
    const chronicleEvery = thermalTier === 'hot'
      ? CHRONICLE_CADENCE_NORMAL_TICKS * 2
      : CHRONICLE_CADENCE_NORMAL_TICKS;

    if (this.totalTicks % diplomacyEvery === 0) {
      const sensoryNow = this.ecosystem.getSensorySignal();
      const diploRes = this.diplomacy.stepZeroAlloc({
        tick: this.totalTicks,
        nowMs,
        thermalTier,
        economyHealth: econ,
        security: sec,
        happiness: happy,
        warCount: wars,
        alliedCount: allies,
        tradeCount: trades,
        dominantClimateId: this.ecosystem.getDominantClimateId(),
        culturalMemory: this.ecosystem.getCulturalMemory(),
        nesyanPresence: sensoryNow.nesyanPresence,
        dominantPlayerSchool: dominantSchool,
      });

      // Feed diplomatic events into ChronicleRingBuffer via zero-alloc index loop
      for (let i = 0; i < diploRes.eventCount; i += 1) {
        const diploType: DiplomaticEventType = this.diplomacy.getLastEventTypesFast(i);
        const diploSeverity = this.diplomacy.getEventSeverityAt(i);
        this.chronicle.ingestDiplomaticEvent(
          diploType,
          this.totalTicks,
          nowMs,
          this.diplomacy.getEventActorIdAt(i),
          this.diplomacy.getEventTargetIdAt(i),
          diploSeverity,
        );
        if (this.devTraceEnabled) {
          const eventKey =
            diploType === 'FACTION_PACT_SIGNED'
              ? 'diplomacy_pact'
              : diploType === 'FACTION_WAR_DECLARED'
                ? 'diplomacy_war'
                : diploType === 'FACTION_REBELLION_BREWING'
                  ? 'diplomacy_rebellion'
                  : diploType === 'FACTION_TRUCE_SEEKING'
                    ? 'diplomacy_truce'
                    : 'diplomacy_rebuilding';
          this.recordDevTrace({
            category: 'diplomacy',
            eventKey,
            reasonKey: 'diplomacy_transition',
            tickIndex: this.totalTicks,
            timestampMs: nowMs,
            numericMeta: { severity: diploSeverity },
          });
        }
      }

      // v1.1 Bounded A* GOAP: plan 1 rotating faction per diplomacy cadence tick (< 0.05ms, zero core PRNG mutation)
      const factionList = this.diplomacy.getFactionSummaries();
      if (factionList.length > 0) {
        const fIdx = this.goapRotateIdx % factionList.length;
        this.goapRotateIdx = (this.goapRotateIdx + 1) % factionList.length;
        const targetFaction = factionList[fIdx];
        const climateStress = clampFinite(sensoryNow.biomeShiftRatio * 0.65 + sensoryNow.tensionLevel * 0.35, 0, 1, 0.2);
        const goapWorld = mapFactionSummaryToGoapWorldState(targetFaction, {
          economyHealth: econ,
          security: sec,
          threatLevel,
          climateStress,
          mainStoryBeatActive,
          crisesInLast24h: this.crisisTimestampsMs.length,
        });
        const prevPlan = this.factionGoapPlans.get(targetFaction.factionId);
        const nextPlan = planFactionGoapStrategy(goapWorld);
        this.factionGoapPlans.set(targetFaction.factionId, nextPlan);
        if (!nextPlan.isFallback) {
          this.latestActiveGoapPlan = nextPlan;
          if (
            !mainStoryBeatActive &&
            prevPlan?.goalId !== nextPlan.goalId &&
            this.totalTicks - this.lastGoapChronicleTick >= 12
          ) {
            this.lastGoapChronicleTick = this.totalTicks;
            this.chronicle.recordEvent({
              tick: this.totalTicks,
              nowMs,
              eventKey: 'chronicle_faction_plan',
              actorFactionId: targetFaction.factionId,
              severity: nextPlan.blockedByCanonGuard ? 0.25 : 0.4,
            });
          }
        }
      }
    }

    const prevStoryYield = this.devTraceEnabled ? this.chronicle.isStoryYieldActive() : false;
    if (mainStoryBeatActive) {
      // Immediate Story Yield (Canon Guard) on ANY tick while main story beat is active
      this.chronicle.setStoryYieldActive(true);
      if (this.devTraceEnabled && !prevStoryYield) {
        this.recordDevTrace({
          category: 'chronicle',
          eventKey: 'chronicle_story_yield_started',
          reasonKey: 'story_yield_active',
          tickIndex: this.totalTicks,
          timestampMs: nowMs,
          numericMeta: { activeArcCount: this.chronicle.getActiveArcCount() },
        });
      }
    } else if (this.totalTicks % chronicleEvery === 0) {
      const sensoryNow = this.ecosystem.getSensorySignal();
      const chronRes = this.chronicle.stepZeroAlloc({
        tick: this.totalTicks,
        nowMs,
        thermalTier,
        economyHealth: econ,
        nesyanPresence: sensoryNow.nesyanPresence,
        warRelationRatio: this.diplomacy.getWarRelationRatio(),
        dominantClimateId: this.ecosystem.getDominantClimateId(),
        mainStoryBeatActive: false,
        primaryActorFactionId: this.diplomacy.getFactionIdAt(0),
        primaryTargetFactionId: this.diplomacy.getFactionIdAt(1),
      });
      if (this.devTraceEnabled) {
        if (prevStoryYield && !chronRes.storyYieldActive) {
          this.recordDevTrace({
            category: 'chronicle',
            eventKey: 'chronicle_story_yield_ended',
            reasonKey: 'story_yield_released',
            tickIndex: this.totalTicks,
            timestampMs: nowMs,
            numericMeta: { activeArcCount: chronRes.activeArcCount },
          });
        }
        if (chronRes.newArcsIssued > 0) {
          this.recordDevTrace({
            category: 'chronicle',
            eventKey: 'chronicle_arc_started',
            reasonKey: 'chronicle_cadence',
            tickIndex: this.totalTicks,
            timestampMs: nowMs,
            numericMeta: {
              count: chronRes.newArcsIssued,
              activeArcCount: chronRes.activeArcCount,
            },
          });
        }
        if (chronRes.completedArcsThisTick > 0) {
          this.recordDevTrace({
            category: 'chronicle',
            eventKey: 'chronicle_arc_completed',
            reasonKey: 'chronicle_cadence',
            tickIndex: this.totalTicks,
            timestampMs: nowMs,
            numericMeta: {
              count: chronRes.completedArcsThisTick,
              activeArcCount: chronRes.activeArcCount,
            },
          });
        }
      }
    } else if (this.chronicle.isStoryYieldActive()) {
      this.chronicle.setStoryYieldActive(false);
      if (this.devTraceEnabled) {
        this.recordDevTrace({
          category: 'chronicle',
          eventKey: 'chronicle_story_yield_ended',
          reasonKey: 'story_yield_released',
          tickIndex: this.totalTicks,
          timestampMs: nowMs,
          numericMeta: { activeArcCount: this.chronicle.getActiveArcCount() },
        });
      }
    }

    // 5d. Pack 6-A — Staggered Cadence for Living Fauna (3t / 6t hot) & Weapon Doctrine (3t / 6t hot)
    const faunaEvery = thermalTier === 'hot'
      ? FAUNA_CADENCE_NORMAL_TICKS * 2
      : FAUNA_CADENCE_NORMAL_TICKS;
    const weaponEvery = thermalTier === 'hot'
      ? WEAPON_DOCTRINE_CADENCE_NORMAL_TICKS * 2
      : WEAPON_DOCTRINE_CADENCE_NORMAL_TICKS;

    if (this.totalTicks % faunaEvery === 0) {
      const sensoryNow = this.ecosystem.getSensorySignal();
      const prevAwakened = this.devTraceEnabled ? this.fauna.getSummary().awakenedMythicalCount : 0;
      const faunaSummary = this.fauna.stepZeroAlloc({
        tick: this.totalTicks,
        nowMs,
        thermalTier,
        economyHealth: econ,
        cityCount: cities,
        population: pop,
        dominantClimateId: this.ecosystem.getDominantClimateId(),
        physics: overridePhysics,
        nesyanPresence: sensoryNow.nesyanPresence,
        daoLawFactor: overridePhysics?.originEnergyDensity ?? this.basePlanetPhysics.originEnergyDensity,
        mainStoryBeatActive,
      });
      if (this.devTraceEnabled && faunaSummary.awakenedMythicalCount !== prevAwakened) {
        this.recordDevTrace({
          category: 'fauna_weapons',
          eventKey:
            faunaSummary.awakenedMythicalCount > prevAwakened
              ? 'fauna_mythical_awakened'
              : 'fauna_mythical_dormant',
          reasonKey: 'mythical_resonance',
          tickIndex: this.totalTicks,
          timestampMs: nowMs,
          numericMeta: { awakenedCount: faunaSummary.awakenedMythicalCount },
        });
      }
    } else {
      this.fauna.clearCityAttackFlags();
    }

    if (this.totalTicks % weaponEvery === 0) {
      const prevMythicWeapons = this.devTraceEnabled
        ? this.weaponDoctrine.getSummary().mythicForgedCount
        : 0;
      const prevEvoVersion = this.devTraceEnabled ? this.weaponDoctrine.getEvolutionVersion() : 0;
      const wpnSummary = this.weaponDoctrine.stepZeroAlloc({
        tick: this.totalTicks,
        thermalTier,
        dominantClimateId: this.ecosystem.getDominantClimateId(),
        culturalMemory: this.ecosystem.getCulturalMemory(),
        physics: overridePhysics,
        activeCatalystKey: this.fauna.getActiveCatalystKey(),
        factions: this.cachedFactionSummaries,
      });
      if (this.devTraceEnabled) {
        const nextEvoVersion = this.weaponDoctrine.getEvolutionVersion();
        if (
          wpnSummary.mythicForgedCount !== prevMythicWeapons ||
          nextEvoVersion !== prevEvoVersion
        ) {
          this.recordDevTrace({
            category: 'fauna_weapons',
            eventKey: 'weapon_doctrine_upgraded',
            reasonKey: 'catalyst_doctrine_sync',
            tickIndex: this.totalTicks,
            timestampMs: nowMs,
            numericMeta: {
              mythicCount: wpnSummary.mythicForgedCount,
              evolutionVersion: nextEvoVersion,
            },
          });
        }
      }
    }

    // 5e. Pack 6-B — Macro-to-Micro lazy zoom: ZERO work when outside any workshop
    if (this.workshopInterior.isActive()) {
      const wsSnap = this.workshopInterior.step(dtSec);
      if (
        this.devTraceEnabled &&
        wsSnap &&
        wsSnap.completedItemsCount > this.lastWorkshopCompletedCount
      ) {
        this.lastWorkshopCompletedCount = wsSnap.completedItemsCount;
        this.recordDevTrace({
          category: 'workshop',
          eventKey: 'workshop_item_completed',
          reasonKey: 'worker_cycle_complete',
          tickIndex: this.totalTicks,
          timestampMs: nowMs,
          numericMeta: { completedItems: wsSnap.completedItemsCount },
        });
      }
    }

    // Prune crisis timestamps older than 24h
    this.pruneCrisisHistory(nowMs);

    // 6. Decide whitelisted action under strict guardrails
    const proposal = this.evaluateWhitelistedAction({
      nowMs,
      unlockLayer,
      econ,
      happy,
      sec,
      wars,
      allies,
      trades,
      cities,
      dominantSchool,
      thermalTier,
      threatLevel,
      cityNeedsEmergentBuilding: Boolean(snapshot?.cityNeedsEmergentBuilding),
      cityNeedsReactiveJob: Boolean(snapshot?.cityNeedsReactiveJob),
      activeCityId: typeof snapshot?.activeCityId === 'string' && snapshot.activeCityId.trim().length > 0
        ? snapshot.activeCityId.trim()
        : 'city_0',
    });

    this.lastAction = proposal.action;
    if (this.devTraceEnabled) {
      this.lastTickDurationMs = Math.round(Math.max(0, nowPerformanceMs() - perfStart) * 1000) / 1000;
    }
    return proposal;
  }

  /**
   * Fast-forwards simulation across long offline absences.
   * Guaranteed bounded runtime strictly under 50ms.
   */
  public fastForwardOffline(
    elapsedMs: number,
    snapshot: PlanetTelemetrySnapshot,
  ): FastForwardResult {
    const startPerf = nowPerformanceMs();
    const safeElapsed = clampFinite(elapsedMs, 0, MAX_OFFLINE_ELAPSED_MS, 0);
    const nowMs = sanitizeNonNegativeInt(snapshot?.nowMs, Number.MAX_SAFE_INTEGER, Date.now());

    if (this.killSwitchActive || safeElapsed <= 0) {
      return {
        elapsedMs: safeElapsed,
        simulatedSteps: 0,
        durationMs: Math.max(0, nowPerformanceMs() - startPerf),
        generationsEvolved: 0,
        cappedByBudget: false,
      };
    }

    const econ = clampFinite(snapshot?.economyHealth, 0, 1, 0.5);
    const happy = clampFinite(snapshot?.happiness, 0, 1, 0.5);
    const sec = clampFinite(snapshot?.security, 0, 1, 0.5);
    const pop = clampFinite(snapshot?.population, 0, 10_000_000, 0);
    const wars = sanitizeNonNegativeInt(snapshot?.warCount, 500, 0);
    const allies = sanitizeNonNegativeInt(snapshot?.alliedCount, 500, 0);
    const trades = sanitizeNonNegativeInt(snapshot?.tradeCount, 500, 0);
    const cities = sanitizeNonNegativeInt(snapshot?.cityCount, 500, 1);
    const unlockLayer = sanitizeNonNegativeInt(snapshot?.unlockLayer, 100, 0);
    const dominantSchool = sanitizeCosmicSchoolId(snapshot?.dominantPlayerSchool, 0);
    const thermalTier = sanitizeThermalTier(snapshot?.thermalTier);
    const budget = THERMAL_BUDGETS[thermalTier];
    const threatLevel = clampFinite(wars * 0.14 + (1 - sec) * 0.55 + (1 - econ) * 0.2, 0, 1, 0.1);

    // Macro logarithmic step scaling so 30 days finishes in <= 48 steps
    const minutes = safeElapsed / 60_000;
    const targetSteps = Math.max(
      1,
      Math.min(MAX_FAST_FORWARD_STEPS, Math.round(4 + Math.log2(1 + minutes) * 4)),
    );
    const dtSecPerStep = clampFinite((safeElapsed / 1000) / targetSteps, 1, 60, 10);

    let simulatedSteps = 0;
    let generationsEvolved = 0;
    let cappedByBudget = false;

    for (let i = 0; i < targetSteps; i += 1) {
      if (nowPerformanceMs() - startPerf >= FAST_FORWARD_TIME_BUDGET_MS) {
        cappedByBudget = true;
        break;
      }
      this.vm.stepZeroAlloc(dtSecPerStep, econ, threatLevel, budget.activeAgents);
      this.totalTicks += 1;
      simulatedSteps += 1;

      if (!this.evolutionPaused && this.evolutionRate > 0 && i % 16 === 15) {
        const counter = unlockLayer >= 2 ? getCounterSchool(dominantSchool) : undefined;
        this.vm.evolveGeneration(this.prng, {
          elitismCount: 8,
          mutationRate: 0.16,
          minDiversityTarget: 0.35,
          targetSchoolIndex: counter,
        });
        generationsEvolved += 1;
      }
    }

    // Update metaProfile and apply single spatial decay pass
    this.updateMetaProfile(
      econ,
      happy,
      sec,
      pop,
      wars,
      allies,
      trades,
      cities,
      dominantSchool,
      snapshot?.schoolScores,
      unlockLayer,
    );
    this.diffuseSpatialMapZeroAlloc(0.12);

    this.lastTickAtMs = Math.max(this.lastTickAtMs, nowMs);
    this.pruneCrisisHistory(nowMs);

    return {
      elapsedMs: safeElapsed,
      simulatedSteps,
      durationMs: Math.max(0, nowPerformanceMs() - startPerf),
      generationsEvolved,
      cappedByBudget,
    };
  }

  /**
   * Secure synchronous directive gateway (retained for unit tests & DEV-only `local_gm`).
   * Validates expiration, replay protection (`directiveId`), and integrity signature
   * before mutating state. Captures rollback snapshot.
   */
  public applyDirective(
    directive: AiDirective,
    nowMs: number = Date.now(),
    integrityKey?: string,
  ): DirectiveApplyResult {
    const safeNow = sanitizeNonNegativeInt(nowMs, Number.MAX_SAFE_INTEGER, Date.now());
    const id = typeof directive?.directiveId === 'string' ? directive.directiveId.trim() : '';

    if (
      !directive ||
      !id ||
      typeof directive.type !== 'string' ||
      typeof directive.expiresAtMs !== 'number' ||
      !Number.isFinite(directive.expiresAtMs) ||
      typeof directive.issuedAtMs !== 'number' ||
      !Number.isFinite(directive.issuedAtMs) ||
      !directive.payload ||
      typeof directive.payload !== 'object'
    ) {
      return { ok: false, directiveId: id, reason: 'MALFORMED' };
    }

    if (!ALLOWED_DIRECTIVE_TYPES.has(directive.type)) {
      return { ok: false, directiveId: id, reason: 'UNSUPPORTED_TYPE' };
    }

    if (safeNow > directive.expiresAtMs) {
      return { ok: false, directiveId: id, reason: 'EXPIRED' };
    }

    if (this.processedDirectiveSet.has(id)) {
      return { ok: false, directiveId: id, reason: 'DUPLICATE' };
    }

    if (!verifyDirectiveSignature(directive, integrityKey)) {
      return { ok: false, directiveId: id, reason: 'INVALID_SIGNATURE' };
    }

    return this.commitValidatedDirectiveMutation(directive, id, safeNow);
  }

  /**
   * Production asymmetric Ed25519 directive gateway:
   * - `remote_signed` (default) MUST pass real Ed25519 WebCrypto verification against `publicKeyBase64`.
   * - `local_gm` is permitted ONLY when `options.allowLocalGm === true` (DEV mode).
   * - Preserves full rollback snapshot and bounded `processedDirectiveIds` replay protection.
   */
  public async applySignedDirectiveAsync(
    directive: AiDirective,
    nowMs: number = Date.now(),
    publicKeyBase64: string = '',
    options?: SignedDirectiveOptions,
  ): Promise<DirectiveApplyResult> {
    const safeNow = sanitizeNonNegativeInt(nowMs, Number.MAX_SAFE_INTEGER, Date.now());
    const id = typeof directive?.directiveId === 'string' ? directive.directiveId.trim() : '';

    if (
      !directive ||
      !id ||
      typeof directive.type !== 'string' ||
      typeof directive.expiresAtMs !== 'number' ||
      !Number.isFinite(directive.expiresAtMs) ||
      typeof directive.issuedAtMs !== 'number' ||
      !Number.isFinite(directive.issuedAtMs) ||
      ((!directive.payload || typeof directive.payload !== 'object') &&
        directive.value === undefined)
    ) {
      return { ok: false, directiveId: id, reason: 'MALFORMED' };
    }

    if (!ALLOWED_DIRECTIVE_TYPES.has(directive.type)) {
      return { ok: false, directiveId: id, reason: 'UNSUPPORTED_TYPE' };
    }

    const expectedRealm =
      typeof options?.expectedRealmId === 'string' && options.expectedRealmId.trim().length > 0
        ? options.expectedRealmId.trim()
        : this.realmId;
    if (
      typeof directive.targetRealmId === 'string' &&
      directive.targetRealmId.trim().length > 0 &&
      directive.targetRealmId.trim() !== '*' &&
      directive.targetRealmId.trim() !== expectedRealm
    ) {
      return { ok: false, directiveId: id, reason: 'REALM_MISMATCH' };
    }

    if (safeNow > directive.expiresAtMs) {
      return { ok: false, directiveId: id, reason: 'EXPIRED' };
    }

    if (this.processedDirectiveSet.has(id)) {
      return { ok: false, directiveId: id, reason: 'DUPLICATE' };
    }

    const resolvedSource =
      directive.source ??
      (directive.issuer === 'local_gm' ? 'local_gm' : 'remote_signed');

    if (resolvedSource === 'local_gm') {
      if (!options?.allowLocalGm) {
        return { ok: false, directiveId: id, reason: 'UNAUTHORIZED_SOURCE' };
      }
      const edValid =
        typeof publicKeyBase64 === 'string' && publicKeyBase64.trim().length > 0
          ? await verifyDirectiveEd25519(directive, publicKeyBase64)
          : false;
      if (!edValid && !verifyDirectiveSignature(directive)) {
        return { ok: false, directiveId: id, reason: 'INVALID_SIGNATURE' };
      }
      return this.commitValidatedDirectiveMutation(directive, id, safeNow);
    }

    if (resolvedSource !== 'remote_signed') {
      return { ok: false, directiveId: id, reason: 'UNAUTHORIZED_SOURCE' };
    }

    const verified = await verifyDirectiveEd25519(directive, publicKeyBase64);
    if (!verified) {
      return { ok: false, directiveId: id, reason: 'INVALID_SIGNATURE' };
    }

    return this.commitValidatedDirectiveMutation(directive, id, safeNow);
  }

  private commitValidatedDirectiveMutation(
    directive: AiDirective,
    id: string,
    safeNow: number,
  ): DirectiveApplyResult {
    // Capture rollback snapshot BEFORE applying mutation
    this.rollbackSnapshot = {
      nesyanSchool: this.nesyanSchool,
      nesyanAdaptationScore: this.nesyanAdaptationScore,
      evolutionRate: this.evolutionRate,
      evolutionPaused: this.evolutionPaused,
      killSwitchActive: this.killSwitchActive,
      biasVector: [
        this.biasVector[0],
        this.biasVector[1],
        this.biasVector[2],
        this.biasVector[3],
      ],
      vmState: this.vm.exportState(),
      capturedAtMs: safeNow,
      sourceDirectiveId: id,
    };

    const payload =
      directive.payload && typeof directive.payload === 'object' ? directive.payload : {};

    switch (directive.type) {
      case 'SET_BIAS': {
        const rawVec =
          payload.biasVector !== undefined ? payload.biasVector : directive.value;
        const vec = sanitizeBiasVector(rawVec);
        this.biasVector[0] = vec[0];
        this.biasVector[1] = vec[1];
        this.biasVector[2] = vec[2];
        this.biasVector[3] = vec[3];
        break;
      }
      case 'SHIFT_EVOLUTION_RATE': {
        const rawRate =
          payload.evolutionRate !== undefined ? payload.evolutionRate : directive.value;
        this.evolutionRate = clampFinite(rawRate, 0, 3, this.evolutionRate);
        break;
      }
      case 'PAUSE_EVOLUTION': {
        const rawPaused =
          payload.paused !== undefined ? payload.paused : directive.value;
        this.evolutionPaused = Boolean(rawPaused);
        break;
      }
      case 'KILL_SWITCH': {
        const rawActive =
          payload.active !== undefined ? payload.active : directive.value;
        this.killSwitchActive = Boolean(rawActive);
        if (this.killSwitchActive) {
          this.lastAction = 'NO_OP';
        }
        break;
      }
      case 'RESET_GENOME': {
        const rawSeed =
          payload.newSeed !== undefined ? payload.newSeed : directive.value;
        const nextSeed =
          rawSeed !== undefined && typeof rawSeed === 'number' && Number.isFinite(rawSeed)
            ? Math.floor(rawSeed) >>> 0
            : (this.seed ^ ((this.totalTicks + 1) * 0x9e3779b1)) >>> 0;
        const resetPrng = new DeterministicPrng(nextSeed);
        this.prng.setState(resetPrng.getState());
        this.vm.resetRandom(this.prng);
        break;
      }
    }

    // Track directiveId for replay prevention (bounded ring)
    this.processedDirectiveIds.push(id);
    this.processedDirectiveSet.add(id);
    while (this.processedDirectiveIds.length > MAX_PROCESSED_DIRECTIVES) {
      const removed = this.processedDirectiveIds.shift();
      if (removed) {
        this.processedDirectiveSet.delete(removed);
      }
    }

    if (this.devTraceEnabled) {
      this.recordDevTrace({
        category: 'core_crisis',
        eventKey: 'directive_applied',
        reasonKey: 'directive_applied',
        tickIndex: this.totalTicks,
        timestampMs: safeNow,
        numericMeta: {
          evolutionRate: this.evolutionRate,
        },
      });
    }

    return { ok: true, directiveId: id, appliedType: directive.type };
  }

  public getProcessedDirectiveIds(): readonly string[] {
    return [...this.processedDirectiveIds];
  }

  /**
   * Zero-allocation batched terrain/magma/slope hazard sync from a Float32Array
   * (`[gx, gy, moisture, isMagmaFlag, slopeDeg]` per cell).
   */
  public applyHazardsBatchZeroAlloc(
    hazards: Float32Array,
    stride: number = HAZARD_BATCH_STRIDE,
    cellCount?: number,
    maxWalkableSlopeDeg = 36,
  ): HazardsBatchSyncResult {
    if (!(hazards instanceof Float32Array) || hazards.length === 0) {
      return { syncedCells: 0, impassableCount: 0, averageHazard: 0 };
    }
    const safeStride = Math.max(
      HAZARD_BATCH_STRIDE,
      Math.floor(clampFinite(stride, HAZARD_BATCH_STRIDE, 32, HAZARD_BATCH_STRIDE)),
    );
    const maxCellsByLength = Math.floor(hazards.length / safeStride);
    const count =
      cellCount !== undefined
        ? Math.floor(clampFinite(cellCount, 0, maxCellsByLength, 0))
        : maxCellsByLength;

    if (count <= 0) {
      return { syncedCells: 0, impassableCount: 0, averageHazard: 0 };
    }

    const safeMaxSlope = clampFinite(maxWalkableSlopeDeg, 15, 55, 36);
    let hazardSum = 0;
    let impassableCount = 0;

    for (let i = 0; i < count; i += 1) {
      const base = i * safeStride;
      const gx = Math.floor(clampFinite(hazards[base], 0, SPATIAL_GRID_SIZE - 1, 0));
      const gy = Math.floor(clampFinite(hazards[base + 1], 0, SPATIAL_GRID_SIZE - 1, 0));
      const moisture = clampFinite(hazards[base + 2], 0, 1, 0);
      const magmaRaw = hazards[base + 3];
      const isMagma = Number.isFinite(magmaRaw) && magmaRaw >= 0.5;
      const slopeDeg = clampFinite(hazards[base + 4], 0, 90, 0);

      const hazardScore = syncTerrainHazardToGrid(
        this.spatialMap,
        gx,
        gy,
        moisture,
        isMagma,
        slopeDeg,
        safeMaxSlope,
      );
      this.ecosystem.applyTerrainCellInput(gx, gy, moisture, isMagma, slopeDeg);
      hazardSum += Number.isFinite(hazardScore) ? hazardScore : 0;
      if (isMagma || slopeDeg > safeMaxSlope) {
        impassableCount += 1;
      }
    }

    const averageHazard = clampFinite(hazardSum / count, 0, 1, 0);
    return {
      syncedCells: count,
      impassableCount,
      averageHazard: Math.round(averageHazard * 10000) / 10000,
    };
  }

  /**
   * Restores the exact AI configuration and genome captured immediately
   * before the last accepted directive.
   */
  public rollbackLastDirective(): boolean {
    if (!this.rollbackSnapshot) return false;
    const snap = this.rollbackSnapshot;
    this.nesyanSchool = sanitizeCosmicSchoolId(snap.nesyanSchool, 0);
    this.nesyanAdaptationScore = clampFinite(snap.nesyanAdaptationScore, 0, 1, 0);
    this.evolutionRate = clampFinite(snap.evolutionRate, 0, 3, 1);
    this.evolutionPaused = Boolean(snap.evolutionPaused);
    this.killSwitchActive = Boolean(snap.killSwitchActive);
    this.biasVector[0] = clampFinite(snap.biasVector[0], -1, 1, 0);
    this.biasVector[1] = clampFinite(snap.biasVector[1], -1, 1, 0);
    this.biasVector[2] = clampFinite(snap.biasVector[2], -1, 1, 0);
    this.biasVector[3] = clampFinite(snap.biasVector[3], -1, 1, 0);
    this.vm.importState(snap.vmState, this.prng);
    this.rollbackSnapshot = null;
    return true;
  }

  public setKillSwitch(active: boolean): void {
    this.killSwitchActive = Boolean(active);
    if (this.killSwitchActive) {
      this.lastAction = 'NO_OP';
    }
  }

  public serialize(): SerializedAiBrain {
    const ecoDelta = this.ecosystem.exportCompactDelta();
    const payloadWithoutChecksum: Omit<SerializedAiBrain, 'checksum'> = {
      version: AI_BRAIN_VERSION,
      schemaVersion: 2,
      saveId: this.saveId,
      realmId: this.realmId,
      seed: this.seed,
      prngState: this.prng.getState(),
      createdAtMs: this.createdAtMs,
      lastTickAtMs: this.lastTickAtMs,
      totalTicks: this.totalTicks,
      activePlayMs: this.activePlayMs,
      metaProfile: roundArray3(this.metaProfile),
      spatialMap: roundArray3(this.spatialMap),
      vmState: this.vm.exportState(),
      nesyanSchool: this.nesyanSchool,
      nesyanAdaptationScore: Math.round(this.nesyanAdaptationScore * 10000) / 10000,
      evolutionRate: Math.round(this.evolutionRate * 10000) / 10000,
      evolutionPaused: this.evolutionPaused,
      killSwitchActive: this.killSwitchActive,
      biasVector: [
        Math.round(this.biasVector[0] * 1000) / 1000,
        Math.round(this.biasVector[1] * 1000) / 1000,
        Math.round(this.biasVector[2] * 1000) / 1000,
        Math.round(this.biasVector[3] * 1000) / 1000,
      ],
      crisisTimestampsMs: [...this.crisisTimestampsMs],
      lastCrisisAtMs: this.lastCrisisAtMs,
      lastAdvisorReportAtMs: this.lastAdvisorReportAtMs,
      lastPactProposalAtMs: this.lastPactProposalAtMs,
      processedDirectiveIds: [...this.processedDirectiveIds],
      rollbackSnapshot: this.rollbackSnapshot
        ? {
            ...this.rollbackSnapshot,
            biasVector: [...this.rollbackSnapshot.biasVector] as [number, number, number, number],
          }
        : null,
      culturalMemory: ecoDelta.culturalMemory,
      climateDeltaCells: ecoDelta.climateDeltaCells,
      diplomacyState: this.diplomacy.exportCompactState(),
      chronicleState: this.chronicle.exportCompactState(),
      faunaState: this.fauna.exportCompactState(),
      weaponDoctrineState: this.weaponDoctrine.exportCompactState(),
    };

    const checksum = computeBrainChecksum(payloadWithoutChecksum);
    return {
      ...payloadWithoutChecksum,
      checksum,
    };
  }

  public static deserialize(
    raw: unknown,
    expectedScope?: { readonly saveId?: string; readonly realmId?: string },
  ): DeserializeAiBrainResult {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, brain: null, error: 'INVALID_PAYLOAD' };
    }

    const record = raw as Record<string, unknown>;
    const rawVersion =
      typeof record.version === 'number' && Number.isFinite(record.version)
        ? Math.floor(record.version)
        : 0;

    if (rawVersion > AI_BRAIN_VERSION) {
      return { ok: false, brain: null, error: 'FUTURE_VERSION' };
    }

    const migration = migrateAiBrainState(raw, expectedScope);
    const candidate = migration.brain;

    if (
      expectedScope?.saveId &&
      candidate.saveId !== expectedScope.saveId.trim()
    ) {
      return { ok: false, brain: null, error: 'SCOPE_MISMATCH' };
    }
    if (
      expectedScope?.realmId &&
      candidate.realmId !== expectedScope.realmId.trim()
    ) {
      return { ok: false, brain: null, error: 'SCOPE_MISMATCH' };
    }

    if (typeof candidate.checksum !== 'string' || candidate.checksum.length === 0) {
      return { ok: false, brain: null, error: 'CHECKSUM_MISMATCH' };
    }

    const { checksum, ...withoutChecksum } = candidate;
    const expectedChecksum = computeBrainChecksum(withoutChecksum);
    if (checksum !== expectedChecksum) {
      return { ok: false, brain: null, error: 'CHECKSUM_MISMATCH' };
    }

    const instance = new TakvinGenesisAI({
      saveId: candidate.saveId,
      realmId: candidate.realmId,
      seed: candidate.seed,
      createdAtMs: candidate.createdAtMs,
    });

    instance.prng.setState(candidate.prngState);
    instance.lastTickAtMs = sanitizeNonNegativeInt(candidate.lastTickAtMs, Number.MAX_SAFE_INTEGER, 0);
    instance.totalTicks = sanitizeNonNegativeInt(candidate.totalTicks, Number.MAX_SAFE_INTEGER, 0);
    instance.activePlayMs = sanitizeNonNegativeInt(candidate.activePlayMs, Number.MAX_SAFE_INTEGER, 0);

    for (let i = 0; i < META_PROFILE_DIM; i += 1) {
      instance.metaProfile[i] = clampFinite(candidate.metaProfile?.[i], 0, 1, 0.5);
    }
    for (let i = 0; i < SPATIAL_BUFFER_LEN; i += 1) {
      instance.spatialMap[i] = clampFinite(candidate.spatialMap?.[i], 0, 1, 0);
    }
    instance.vm.importState(candidate.vmState, instance.prng);

    instance.nesyanSchool = sanitizeCosmicSchoolId(candidate.nesyanSchool, 0);
    instance.nesyanAdaptationScore = clampFinite(candidate.nesyanAdaptationScore, 0, 1, 0);
    instance.evolutionRate = clampFinite(candidate.evolutionRate, 0, 3, 1);
    instance.evolutionPaused = Boolean(candidate.evolutionPaused);
    instance.killSwitchActive = Boolean(candidate.killSwitchActive);

    const bias = sanitizeBiasVector(candidate.biasVector);
    instance.biasVector.set(bias);

    instance.crisisTimestampsMs = Array.isArray(candidate.crisisTimestampsMs)
      ? candidate.crisisTimestampsMs
          .filter((t) => typeof t === 'number' && Number.isFinite(t) && t >= 0)
          .slice(-16)
      : [];
    instance.lastCrisisAtMs = sanitizeNonNegativeInt(candidate.lastCrisisAtMs, Number.MAX_SAFE_INTEGER, 0);
    instance.lastAdvisorReportAtMs = sanitizeNonNegativeInt(
      candidate.lastAdvisorReportAtMs,
      Number.MAX_SAFE_INTEGER,
      0,
    );
    instance.lastPactProposalAtMs = sanitizeNonNegativeInt(
      candidate.lastPactProposalAtMs,
      Number.MAX_SAFE_INTEGER,
      0,
    );

    instance.processedDirectiveIds = Array.isArray(candidate.processedDirectiveIds)
      ? candidate.processedDirectiveIds.filter((s) => typeof s === 'string' && s.length > 0).slice(-MAX_PROCESSED_DIRECTIVES)
      : [];
    instance.processedDirectiveSet = new Set(instance.processedDirectiveIds);
    instance.rollbackSnapshot = candidate.rollbackSnapshot ?? null;

    if (candidate.culturalMemory || candidate.climateDeltaCells) {
      instance.ecosystem.importCompactDelta({
        culturalMemory: candidate.culturalMemory
          ? sanitizeCulturalMemory(candidate.culturalMemory)
          : undefined,
        climateDeltaCells: candidate.climateDeltaCells
          ? sanitizeClimateDeltaCells(candidate.climateDeltaCells)
          : undefined,
      });
    }
    if (candidate.diplomacyState) {
      instance.diplomacy.importCompactState(candidate.diplomacyState);
      instance.cachedFactionSummaries = instance.diplomacy.getFactionSummaries();
    }
    if (candidate.chronicleState) {
      instance.chronicle.importCompactState(candidate.chronicleState);
    }
    if (candidate.faunaState) {
      instance.fauna.importCompactState(candidate.faunaState);
    }
    if (candidate.weaponDoctrineState) {
      instance.weaponDoctrine.importCompactState(
        candidate.weaponDoctrineState,
        instance.cachedFactionSummaries,
        instance.ecosystem.getDominantClimateId(),
      );
    }

    return {
      ok: true,
      brain: instance,
      migrated: migration.migrated,
    };
  }

  /**
   * Developer-only diagnostics snapshot (never displayed directly to players).
   */
  public getDevInspectorSnapshot(): DevInspectorSnapshot {
    const budget = THERMAL_BUDGETS[this.lastThermalTier];
    const metaCopy: number[] = new Array(META_PROFILE_DIM);
    for (let i = 0; i < META_PROFILE_DIM; i += 1) {
      metaCopy[i] = Math.round(this.metaProfile[i] * 1000) / 1000;
    }

    return {
      version: AI_BRAIN_VERSION,
      saveId: this.saveId,
      realmId: this.realmId,
      totalTicks: this.totalTicks,
      activePlayMs: this.activePlayMs,
      generation: this.vm.getGeneration(),
      diversityScore: this.vm.getDiversityScore(),
      bestFitness: this.vm.getBestFitness(),
      activeAgentLod: budget.activeAgents,
      nesyanSchool: this.nesyanSchool,
      nesyanSchoolLabelFa: COSMIC_SCHOOL_LABELS_FA[this.nesyanSchool],
      nesyanAdaptationScore: Math.round(this.nesyanAdaptationScore * 1000) / 1000,
      evolutionRate: this.evolutionRate,
      evolutionPaused: this.evolutionPaused,
      killSwitchActive: this.killSwitchActive,
      thermalTier: this.lastThermalTier,
      thermalDegradationFactor: budget.degradationFactor,
      crisesInLast24h: this.crisisTimestampsMs.length,
      metaProfile: metaCopy,
      biasVector: [
        Math.round(this.biasVector[0] * 1000) / 1000,
        Math.round(this.biasVector[1] * 1000) / 1000,
        Math.round(this.biasVector[2] * 1000) / 1000,
        Math.round(this.biasVector[3] * 1000) / 1000,
      ],
      processedDirectivesCount: this.processedDirectiveIds.length,
      hasRollbackSnapshot: this.rollbackSnapshot !== null,
      lastAction: this.lastAction,
      dominantClimateId: this.ecosystem.getDominantClimateId(),
      culturalDominantTendency: this.ecosystem.getCulturalMemory().dominantTendency,
      activeFactionCount: this.diplomacy.getActiveFactionCount(),
      warRelationRatio: this.diplomacy.getWarRelationRatio(),
      activeArcCount: this.chronicle.getActiveArcCount(),
      chronicleCount: this.chronicle.getChronicleCount(),
      storyYieldActive: this.chronicle.isStoryYieldActive(),
      domesticFaunaPop: this.fauna.getDomesticPop(),
      wildFaunaPop: this.fauna.getWildPreyPop() + this.fauna.getWildPredatorPop(),
      mythicalAwakenedCount: this.fauna.getSummary().awakenedMythicalCount,
      mythicWeaponsUnlocked: this.weaponDoctrine.getSummary().mythicForgedCount,
      dominantWeaponArchetype: this.weaponDoctrine.getSummary().dominantArchetype,
      ...(this.devTraceEnabled
        ? {
            devTraceEnabled: true,
            lastTickDurationMs: this.lastTickDurationMs,
            devTraceEvents: this.devTraceBuffer?.getOrderedSnapshot() ?? [],
            culturalMemory: this.ecosystem.getCulturalMemory(),
            factions: this.diplomacy.getFactionSummaries(),
            activeArcs: this.chronicle.getActiveArcs(),
            chronicleEntries: this.chronicle.getChronicleEntries(),
            faunaSummary: this.fauna.getSummary(),
            weaponDoctrineSummary: this.weaponDoctrine.getSummary(),
            weaponDoctrines: this.weaponDoctrine.getDoctrines(),
            workshopInteriorSnapshot: this.workshopInterior.getSnapshot(),
          }
        : {}),
    };
  }

  private updateMetaProfile(
    econ: number,
    happy: number,
    sec: number,
    pop: number,
    wars: number,
    allies: number,
    trades: number,
    cities: number,
    dominantSchool: CosmicSchoolId,
    schoolScores: readonly [number, number, number, number] | undefined,
    unlockLayer: number,
  ): void {
    const alpha = 0.08;
    const inv = 1 - alpha;
    const normPop = clampFinite(Math.log10(1 + pop) / 7, 0, 1, 0);
    const normWar = clampFinite(wars / Math.max(1, cities), 0, 1, 0);
    const normDiplo = clampFinite((allies + trades * 0.6) / Math.max(1, cities), 0, 1, 0);
    const normCities = clampFinite(cities / TARGET_PACT_CITIES, 0, 1, 0);
    const normLayer = clampFinite(unlockLayer / 4, 0, 1, 0);

    const avgVmBias = this.vm.getAverageSchoolBias(this.avgSchoolScratch);

    const s0 = schoolScores ? clampFinite(schoolScores[0], 0, 1, 0) : dominantSchool === 0 ? 1 : 0.15;
    const s1 = schoolScores ? clampFinite(schoolScores[1], 0, 1, 0) : dominantSchool === 1 ? 1 : 0.15;
    const s2 = schoolScores ? clampFinite(schoolScores[2], 0, 1, 0) : dominantSchool === 2 ? 1 : 0.15;
    const s3 = schoolScores ? clampFinite(schoolScores[3], 0, 1, 0) : dominantSchool === 3 ? 1 : 0.15;

    this.metaProfile[0] = this.metaProfile[0] * inv + econ * alpha;
    this.metaProfile[1] = this.metaProfile[1] * inv + happy * alpha;
    this.metaProfile[2] = this.metaProfile[2] * inv + sec * alpha;
    this.metaProfile[3] = this.metaProfile[3] * inv + normPop * alpha;
    this.metaProfile[4] = this.metaProfile[4] * inv + normWar * alpha;
    this.metaProfile[5] = this.metaProfile[5] * inv + normDiplo * alpha;
    this.metaProfile[6] = this.metaProfile[6] * inv + normCities * alpha;
    this.metaProfile[7] = this.metaProfile[7] * inv + normLayer * alpha;
    this.metaProfile[8] = this.metaProfile[8] * inv + s0 * alpha;
    this.metaProfile[9] = this.metaProfile[9] * inv + s1 * alpha;
    this.metaProfile[10] = this.metaProfile[10] * inv + s2 * alpha;
    this.metaProfile[11] = this.metaProfile[11] * inv + s3 * alpha;
    this.metaProfile[12] = this.metaProfile[12] * inv + avgVmBias[0] * alpha;
    this.metaProfile[13] = this.metaProfile[13] * inv + avgVmBias[1] * alpha;
    this.metaProfile[14] = this.metaProfile[14] * inv + avgVmBias[2] * alpha;
    this.metaProfile[15] = this.metaProfile[15] * inv + this.vm.getDiversityScore() * alpha;
  }

  private applySpatialUpdates(
    updates: PlanetTelemetrySnapshot['spatialUpdates'],
    activeAgents: number,
    econ: number,
    threat: number,
  ): void {
    // Stamp compact agent presence onto 32×32×4 grid (zero allocation)
    for (let i = 0; i < activeAgents; i += 1) {
      const gx = Math.floor(this.vm.posX[i]) & 31;
      const gy = Math.floor(this.vm.posY[i]) & 31;
      const base = (gy * SPATIAL_GRID_SIZE + gx) * SPATIAL_CHANNELS;
      this.spatialMap[base] = clampFinite(this.spatialMap[base] * 0.92 + econ * 0.08, 0, 1, 0);
      this.spatialMap[base + 1] = clampFinite(
        this.spatialMap[base + 1] * 0.92 + threat * 0.08,
        0,
        1,
        0,
      );
      this.spatialMap[base + 2] = clampFinite(this.spatialMap[base + 2] + 0.03, 0, 1, 0);
      this.spatialMap[base + 3] = clampFinite(
        this.spatialMap[base + 3] * 0.9 + this.nesyanAdaptationScore * 0.1,
        0,
        1,
        0,
      );
    }

    if (updates && updates.length > 0) {
      for (let i = 0; i < updates.length; i += 1) {
        const u = updates[i];
        const gx = Math.floor(clampFinite(u.x, 0, SPATIAL_GRID_SIZE - 1, 0));
        const gy = Math.floor(clampFinite(u.y, 0, SPATIAL_GRID_SIZE - 1, 0));
        const ch = Math.floor(clampFinite(u.channel, 0, SPATIAL_CHANNELS - 1, 0));
        const idx = (gy * SPATIAL_GRID_SIZE + gx) * SPATIAL_CHANNELS + ch;
        const val = clampFinite(u.value, 0, 1, 0);
        this.spatialMap[idx] = val;
        if (ch === 0) {
          this.ecosystem.applyTerrainCellInput(gx, gy, val, false);
        } else if (ch === 3 && val >= 0.95) {
          const base = (gy * SPATIAL_GRID_SIZE + gx) * SPATIAL_CHANNELS;
          this.ecosystem.applyTerrainCellInput(gx, gy, this.spatialMap[base], true);
        }
      }
    }
  }

  private diffuseSpatialMapZeroAlloc(decayFactor: number): void {
    const keep = clampFinite(1 - decayFactor, 0.5, 0.999, 0.92);
    for (let i = 0; i < SPATIAL_BUFFER_LEN; i += 1) {
      this.spatialMap[i] *= keep;
    }
  }

  private pruneCrisisHistory(nowMs: number): void {
    const cutoff = nowMs - CRISIS_WINDOW_MS;
    let write = 0;
    for (let i = 0; i < this.crisisTimestampsMs.length; i += 1) {
      if (this.crisisTimestampsMs[i] >= cutoff) {
        this.crisisTimestampsMs[write] = this.crisisTimestampsMs[i];
        write += 1;
      }
    }
    this.crisisTimestampsMs.length = write;
  }

  private evaluateWhitelistedAction(ctx: {
    nowMs: number;
    unlockLayer: number;
    econ: number;
    happy: number;
    sec: number;
    wars: number;
    allies: number;
    trades: number;
    cities: number;
    dominantSchool: CosmicSchoolId;
    thermalTier: ThermalTier;
    threatLevel: number;
    cityNeedsEmergentBuilding: boolean;
    cityNeedsReactiveJob: boolean;
    activeCityId: string;
  }): AiActionProposal {
    const {
      nowMs,
      unlockLayer,
      econ,
      happy,
      sec,
      wars,
      allies,
      cities,
      dominantSchool,
      thermalTier,
      threatLevel,
      cityNeedsEmergentBuilding,
      cityNeedsReactiveJob,
      activeCityId,
    } = ctx;

    // 1. Nesyan cosmic school adaptation (unlockLayer >= 2)
    if (unlockLayer >= 2) {
      const counter = getCounterSchool(dominantSchool);
      if (this.nesyanSchool !== counter && this.nesyanAdaptationScore >= 0.72) {
        this.nesyanSchool = counter;
        this.nesyanAdaptationScore = 0;
        if (this.devTraceEnabled) {
          this.recordDevTrace({
            category: 'core_crisis',
            eventKey: 'nesyan_school_shifted',
            reasonKey: 'counter_school_adapt',
            tickIndex: this.totalTicks,
            timestampMs: nowMs,
            numericMeta: { schoolId: counter },
          });
        }
        return {
          action: 'SHIFT_NESYAN_SCHOOL',
          timestampMs: nowMs,
          nesyanSchool: counter,
          messageFa: `جریان نسیان در افق سیاره به سوی مکتب ${COSMIC_SCHOOL_LABELS_FA[counter]} متمایل شد.`,
        };
      }
    }

    // 2. Calibrated Crisis Director (zero-alloc, zero new serialized fields)
    // Combines instantaneous state with cumulative metaProfile trend:
    // metaProfile[0]=econ, [1]=happy, [2]=sec, [4]=normWar, [5]=normDiplo, [8]=science/know.
    const metaEcon = clampFinite(this.metaProfile[0], 0, 1, 0.5);
    const metaHappy = clampFinite(this.metaProfile[1], 0, 1, 0.5);
    const metaSec = clampFinite(this.metaProfile[2], 0, 1, 0.5);
    const metaWar = clampFinite(this.metaProfile[4], 0, 1, 0);
    const metaDiplo = clampFinite(this.metaProfile[5], 0, 1, 0.5);

    const safeCities = Math.max(1, cities);
    const instantDiplo = clampFinite((allies + ctx.trades * 0.6) / safeCities, 0, 1, 0);

    // Instantaneous vs cumulative militarism & welfare indices
    const instantMil = clampFinite(
      wars * 0.14 + (1 - sec) * 0.45 + Math.max(0, 0.5 - happy) * 0.35,
      0,
      1,
      0,
    );
    const cumMil = clampFinite(
      metaWar * 1.15 + (1 - metaSec) * 0.45 + Math.max(0, 0.5 - metaHappy) * 0.35,
      0,
      1,
      0,
    );
    const instantWel = clampFinite(happy * 0.45 + sec * 0.35 + instantDiplo * 0.2, 0, 1, 0.5);
    const cumWel = clampFinite(metaHappy * 0.45 + metaSec * 0.35 + metaDiplo * 0.2, 0, 1, 0.5);

    // Cumulative economic vulnerability (keeps sudden shocks meaningful while calm wealthy states stay stable)
    const econInstability = clampFinite(0.65 - metaEcon, 0, 0.45, 0);

    // Planetary harshness derived from immutable planet physics (Iran-Shahr stays at ~0)
    const tempDeviation = Math.abs(this.basePlanetPhysics.surfaceTempC - 22);
    const envTempStress = clampFinite((tempDeviation - 30) / 100, 0, 0.18, 0);
    const envTectonicStress = clampFinite(
      (0.55 - this.basePlanetPhysics.tectonicStability) * 0.25,
      0,
      0.14,
      0,
    );
    const envPressure = clampFinite(envTempStress + envTectonicStress, 0, 0.22, 0);

    const instantPressure = clampFinite(
      instantMil * 0.62 + (1 - instantWel) * 0.28 + (wars > 0 ? 0.1 : 0) + threatLevel * 0.2,
      0,
      1,
      0,
    );
    const cumulativePressure = clampFinite(
      cumMil * 0.62 + (1 - cumWel) * 0.28 + econInstability * 0.45,
      0,
      1,
      0,
    );
    const rawCrisisPressure = clampFinite(
      instantPressure * 0.55 + cumulativePressure * 0.45 + envPressure,
      0,
      1,
      0,
    );

    // Stability Dampener for peaceful & prosperous playstyles
    const isStableProsperous =
      cumWel >= 0.55 && instantWel >= 0.55 && cumMil <= 0.35 && instantMil <= 0.35;
    const isPeacefulWealthy =
      isStableProsperous && metaEcon >= 0.65 && metaWar <= 0.05 && wars === 0;
    const stabilityDampener = isStableProsperous ? (isPeacefulWealthy ? 0.35 : 0.78) : 1.0;

    // LiveOps SET_BIAS authority: strictly applied AFTER the Stability Dampener
    const externalBiasAvg =
      (this.biasVector[0] + this.biasVector[1] + this.biasVector[2] + this.biasVector[3]) * 0.25;
    const externalBiasAdjustment = clampFinite(externalBiasAvg * 0.6, -0.35, 0.6, 0);

    const finalCrisisPressure = clampFinite(
      rawCrisisPressure * stabilityDampener + externalBiasAdjustment,
      0,
      1,
      0,
    );
    this.lastCrisisPressure = Math.round(finalCrisisPressure * 10000) / 10000;

    // Dynamic cooldown computed statelessly (no new serialized fields).
    // Strong positive SET_BIAS overrides peaceful/balanced pacing back to base 4h.
    let dynamicCooldownMs = MIN_CRISIS_INTERVAL_MS;
    if (externalBiasAdjustment <= 0.15 && isStableProsperous) {
      if (isPeacefulWealthy) {
        dynamicCooldownMs = PEACEFUL_CRISIS_INTERVAL_MS;
      } else if (metaEcon >= 0.45 && finalCrisisPressure < 0.55) {
        dynamicCooldownMs = BALANCED_CRISIS_INTERVAL_MS;
      }
    }

    // Strict invariants preserved: thermal !== hot, econ >= 0.25, calm >= 15m, max 4/24h, interval >= 4h
    const canIssueCrisis =
      thermalTier !== 'hot' &&
      econ >= SOFT_LOCK_ECONOMY_THRESHOLD &&
      this.activePlayMs >= START_CALM_WINDOW_MS &&
      this.crisisTimestampsMs.length < MAX_CRISES_PER_24H &&
      (this.lastCrisisAtMs === 0 || nowMs - this.lastCrisisAtMs >= dynamicCooldownMs);

    if (canIssueCrisis && finalCrisisPressure >= CRISIS_PRESSURE_THRESHOLD) {
      const severity = clampFinite(
        finalCrisisPressure * 0.65 + threatLevel * 0.2 + (unlockLayer >= 2 ? 0.15 : 0),
        0.15,
        0.95,
        0.35,
      );
      this.crisisTimestampsMs.push(nowMs);
      this.lastCrisisAtMs = nowMs;
      this.ecosystem.recordCrisisSurvived();
      if (this.devTraceEnabled) {
        this.recordDevTrace({
          category: 'core_crisis',
          eventKey: 'crisis_triggered',
          reasonKey: externalBiasAdjustment > 0.15 ? 'external_bias' : 'crisis_triggered',
          tickIndex: this.totalTicks,
          timestampMs: nowMs,
          numericMeta: {
            pressure: finalCrisisPressure,
            severity,
            biasAvg: externalBiasAvg,
          },
        });
      }
      return {
        action: 'ISSUE_CRISIS_FOREWARNING',
        timestampMs: nowMs,
        crisisSeverity: Math.round(severity * 100) / 100,
        messageFa: 'نشانه‌هایی از دگرگونی و آشوب در مرزهای دوردست دیده می‌شود؛ تدبیر بیاندیشید.',
      };
    }

    if (this.devTraceEnabled) {
      let suppressReasonKey = '';
      if (thermalTier === 'hot') {
        suppressReasonKey = 'thermal_hot_guard';
      } else if (econ < SOFT_LOCK_ECONOMY_THRESHOLD) {
        suppressReasonKey = 'anti_soft_lock';
      } else if (this.activePlayMs < START_CALM_WINDOW_MS && finalCrisisPressure >= CRISIS_PRESSURE_THRESHOLD) {
        suppressReasonKey = 'calm_window';
      } else if (this.crisisTimestampsMs.length >= MAX_CRISES_PER_24H && finalCrisisPressure >= CRISIS_PRESSURE_THRESHOLD) {
        suppressReasonKey = 'daily_cap';
      } else if (
        this.lastCrisisAtMs > 0 &&
        nowMs - this.lastCrisisAtMs < dynamicCooldownMs &&
        finalCrisisPressure >= CRISIS_PRESSURE_THRESHOLD
      ) {
        suppressReasonKey = 'cooldown';
      } else if (
        isStableProsperous &&
        rawCrisisPressure >= CRISIS_PRESSURE_THRESHOLD &&
        finalCrisisPressure < CRISIS_PRESSURE_THRESHOLD
      ) {
        suppressReasonKey = 'stability_dampener';
      } else if (
        externalBiasAdjustment < -0.05 &&
        rawCrisisPressure * stabilityDampener >= CRISIS_PRESSURE_THRESHOLD &&
        finalCrisisPressure < CRISIS_PRESSURE_THRESHOLD
      ) {
        suppressReasonKey = 'external_bias';
      }

      if (suppressReasonKey) {
        this.recordDevTrace({
          category: 'core_crisis',
          eventKey: 'crisis_suppressed',
          reasonKey: suppressReasonKey,
          tickIndex: this.totalTicks,
          timestampMs: nowMs,
          numericMeta: {
            pressure: finalCrisisPressure,
            rawPressure: rawCrisisPressure,
            economy: econ,
            cooldownHours: Math.round((dynamicCooldownMs / 3_600_000) * 10) / 10,
          },
        });
      }
    }

    // 3. Fifty-city pact proposal (unlockLayer >= 3)
    const pactCooldownOk =
      this.lastPactProposalAtMs === 0 ||
      nowMs - this.lastPactProposalAtMs >= PACT_PROPOSAL_COOLDOWN_MS;
    if (unlockLayer >= 3 && cities >= 2 && pactCooldownOk) {
      this.lastPactProposalAtMs = nowMs;
      const strength = clampFinite(
        (allies / Math.max(1, TARGET_PACT_CITIES)) * 0.5 + happy * 0.3 + econ * 0.2,
        0.1,
        1,
        0.4,
      );
      return {
        action: 'PROPOSE_CITY_PACT',
        timestampMs: nowMs,
        pactStrength: Math.round(strength * 100) / 100,
        targetCityQuota: TARGET_PACT_CITIES,
        messageFa: 'فرستادگان پنجاه شهر زمزمه‌ی پیمان هم‌افزایی و صلح پایدار را سر داده‌اند.',
      };
    }

    const cultureHints = this.ecosystem.getCultureAlignedProposalHints();
    const goapHint = buildGoapProposalHint(this.latestActiveGoapPlan);

    // 3b. HITL emergent building proposal (only when explicitly signaled by city telemetry)
    const bldgCooldownOk =
      this.lastBuildingProposalAtMs === 0 ||
      nowMs - this.lastBuildingProposalAtMs >= CITY_BUILDING_PROPOSAL_COOLDOWN_MS;
    if (cityNeedsEmergentBuilding && thermalTier !== 'hot' && bldgCooldownOk) {
      this.lastBuildingProposalAtMs = nowMs;
      const bldgGoap = goapHint?.action === 'PROPOSE_EMERGENT_BUILDING' ? goapHint : null;
      return {
        action: 'PROPOSE_EMERGENT_BUILDING',
        timestampMs: nowMs,
        cityProposalId: `${activeCityId}_bldg_${nowMs}`,
        cityProposalReasonKey: bldgGoap?.reasonKey ?? cultureHints.buildingReasonKey,
        requiresHumanApproval: true,
        messageFa: bldgGoap?.titleFa ?? 'معماران شهر طرح بنایی تازه و سازگار با اقلیم سیاره آماده کرده‌اند؛ آیا تأیید می‌کنید؟',
        ...(bldgGoap
          ? {
              goapGoalId: bldgGoap.goalId,
              goapPlanSummaryFa: bldgGoap.summaryFa,
              goapStepLabelsFa: bldgGoap.stepLabelsFa,
            }
          : {}),
      };
    }

    // 3c. HITL reactive job proposal (only when explicitly signaled by city telemetry)
    const jobCooldownOk =
      this.lastJobProposalAtMs === 0 ||
      nowMs - this.lastJobProposalAtMs >= CITY_JOB_PROPOSAL_COOLDOWN_MS;
    if (cityNeedsReactiveJob && thermalTier !== 'hot' && jobCooldownOk) {
      this.lastJobProposalAtMs = nowMs;
      const jobGoap = goapHint?.action === 'PROPOSE_REACTIVE_JOB' ? goapHint : null;
      return {
        action: 'PROPOSE_REACTIVE_JOB',
        timestampMs: nowMs,
        cityProposalId: `${activeCityId}_job_${nowMs}`,
        cityProposalReasonKey: jobGoap?.reasonKey ?? cultureHints.jobNeedKey,
        requiresHumanApproval: true,
        messageFa: jobGoap?.titleFa ?? 'نیازهای تازه‌ی شهر پیشه‌ای نو پدید آورده است؛ آیا گشایش آن را می‌پذیرید؟',
        ...(jobGoap
          ? {
              goapGoalId: jobGoap.goalId,
              goapPlanSummaryFa: jobGoap.summaryFa,
              goapStepLabelsFa: jobGoap.stepLabelsFa,
            }
          : {}),
      };
    }

    // 4. Advisor report (3-minute cooldown)
    const advisorCooldownOk =
      this.lastAdvisorReportAtMs === 0 ||
      nowMs - this.lastAdvisorReportAtMs >= ADVISOR_REPORT_COOLDOWN_MS;
    if (advisorCooldownOk && thermalTier !== 'hot') {
      this.lastAdvisorReportAtMs = nowMs;
      let category: AiActionProposal['advisorCategory'] = 'balance';
      let messageFa = 'اوضاع سیاره در تعادل است؛ زمان خوبی برای اندیشه و برنامه‌ریزی است.';
      if (econ < 0.35) {
        category = 'economy';
        messageFa = 'خزانه‌ی شهرها نیازمند سامان‌دهی است؛ تقویت کارگاه‌ها و تجارت اولویت دارد.';
      } else if (wars > 0 || sec < 0.45) {
        category = 'defense';
        messageFa = 'مرزها ناآرام‌تر از همیشه‌اند؛ استحکام دفاع و آماده‌باش نیروها توصیه می‌شود.';
      } else if (allies > 0 && cities >= 2) {
        category = 'diplomacy';
        messageFa = 'روابط با شهرهای همسایه رو به گرمی است؛ پیوندهای بازرگانی سودمند خواهد بود.';
      }
      return {
        action: 'TRIGGER_ADVISOR_REPORT',
        timestampMs: nowMs,
        advisorCategory: category,
        messageFa,
      };
    }

    return {
      action: 'NO_OP',
      timestampMs: nowMs,
      messageFa: '',
    };
  }
}

/**
 * Loads a scoped TakvinGenesisAI brain from localStorage (`takvin_ai_brain_v1_${saveId}_${realmId}`).
 * Automatically recovers cleanly with a fresh deterministic brain if missing or corrupted.
 */
export function loadAiBrainFromStorage(
  saveId: string,
  realmId: string,
  seed?: number,
): { readonly brain: TakvinGenesisAI; readonly recoveredFromCorruption: boolean } {
  const key = buildAiBrainStorageKey(saveId, realmId);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const rawStr = window.localStorage.getItem(key);
      if (rawStr) {
        const parsed: unknown = JSON.parse(rawStr);
        const result = TakvinGenesisAI.deserialize(parsed, { saveId, realmId });
        if (result.ok && result.brain) {
          return { brain: result.brain, recoveredFromCorruption: false };
        }
        return {
          brain: new TakvinGenesisAI({ saveId, realmId, seed, createdAtMs: Date.now() }),
          recoveredFromCorruption: true,
        };
      }
    }
  } catch {
    return {
      brain: new TakvinGenesisAI({ saveId, realmId, seed, createdAtMs: Date.now() }),
      recoveredFromCorruption: true,
    };
  }

  return {
    brain: new TakvinGenesisAI({ saveId, realmId, seed, createdAtMs: Date.now() }),
    recoveredFromCorruption: false,
  };
}

/**
 * Persists a TakvinGenesisAI brain strictly under `takvin_ai_brain_v1_${saveId}_${realmId}`.
 */
export function saveAiBrainToStorage(brain: TakvinGenesisAI): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const key = brain.getStorageKey();
      const serialized = brain.serialize();
      window.localStorage.setItem(key, JSON.stringify(serialized));
      return true;
    }
  } catch {
    // Ignore storage quota or restricted WebView errors
  }
  return false;
}

/**
 * Persists an already-serialized brain (e.g. returned from Web Worker) without
 * re-running serialization on the Main Thread.
 */
export function saveSerializedAiBrainToStorage(serialized: SerializedAiBrain): boolean {
  try {
    if (
      typeof window !== 'undefined' &&
      window.localStorage &&
      serialized &&
      typeof serialized.saveId === 'string' &&
      typeof serialized.realmId === 'string'
    ) {
      const key = buildAiBrainStorageKey(serialized.saveId, serialized.realmId);
      window.localStorage.setItem(key, JSON.stringify(serialized));
      return true;
    }
  } catch {
    // Ignore storage quota or restricted WebView errors
  }
  return false;
}

/**
 * Removes all persisted TakvinGenesisAI entries scoped to `saveId`.
 */
export function clearAiBrainStorageForSave(saveId: string): number {
  const cleanSaveId = typeof saveId === 'string' ? saveId.trim() : '';
  if (!cleanSaveId) return 0;
  let removedCount = 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const prefix = `${AI_BRAIN_STORAGE_PREFIX}${cleanSaveId}_`;
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) {
          keysToRemove.push(k);
        }
      }
      for (let i = 0; i < keysToRemove.length; i += 1) {
        window.localStorage.removeItem(keysToRemove[i]);
        removedCount += 1;
      }
    }
  } catch {
    // Ignore cleanup errors
  }
  return removedCount;
}
