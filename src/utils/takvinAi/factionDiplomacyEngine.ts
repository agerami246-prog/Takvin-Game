/**
 * TakvinGenesisAI (Phase 5) — Faction Diplomacy Engine
 *
 * - 100% pure, deterministic TypeScript; zero DOM/WebGL/eval dependencies.
 * - Isolated Sub-Seed PRNG: `(seed ^ 0x51a7c3) >>> 0` so core TakvinGenesisAI PRNG
 *   sequences and all prior deterministic tests remain 100% untouched.
 * - Zero `Map` or per-tick object allocations inside `stepZeroAlloc()`:
 *   uses flat pre-allocated typed arrays (`Float32Array(36)`, `Uint8Array(36)`, `Int32Array(36)`).
 * - Enforces:
 *   1. Max 6 active factions per planet (sourced from 100-race factory & climate).
 *   2. Hard `storyProtected` Canon Guard lock (at least 2 key factions in `seed_23` Iran-Shahr;
 *      protected factions can trade, ally, rival, or skirmish, but NEVER become `eliminated`).
 *   3. Diplomatic Inertia (cooldown + sustained threshold crossing before stance transitions).
 *   4. 4-Factor Motivation (economic interest, climate compatibility, 5 cultural memory tendencies,
 *      and `nesyanPresence` defensive alliance pressure).
 *   5. Anti-Global-War Cap (if >50% of active undirected pairs are at `war`, new wars are blocked
 *      and war exhaustion drives natural truce-seeking toward Architect mediation).
 */

import { getClimateProfile } from './koppenClimateEngine';
import {
  IRAN_SHAHR_PHYSICS_PROFILE,
  TOTAL_RACES,
  generateRaceBlueprint,
  sanitizePhysicsProfile,
  type PlanetaryPhysicsProfile,
} from './planetaryPhysicsAndWorldFactory';
import {
  DeterministicPrng,
  clampFinite,
  sanitizeNonNegativeInt,
} from './prngAndSecurity';
import {
  DIPLOMACY_STANCES,
  DIPLOMACY_SUB_SEED_MASK,
  MAX_ACTIVE_FACTIONS,
  MAX_FACTION_PAIRS,
  sanitizeCosmicSchoolId,
  type CompactDiplomacyState,
  type CompactFactionState,
  type CosmicSchoolId,
  type CulturalMemoryState,
  type CulturalTendencyKey,
  type DiplomacyStance,
  type DiplomaticEventRecord,
  type DiplomaticEventType,
  type FactionSummary,
  type KoppenClimateId,
  type ThermalTier,
} from './types';

export const DEFAULT_DIPLOMATIC_COOLDOWN_TICKS = 18 as const;
export const INERTIA_SUSTAIN_THRESHOLD = 2.0 as const;
export const GLOBAL_WAR_RATIO_CAP = 0.5 as const;
export const MAX_BUFFERED_DIPLOMATIC_EVENTS = 16 as const;

const STANCE_ALLIED = 0 as const;
const STANCE_TRADE_PACT = 1 as const;
const STANCE_NEUTRAL = 2 as const;
const STANCE_RIVALRY = 3 as const;
const STANCE_WAR = 4 as const;
const STANCE_REBELLION_RISK = 5 as const;

const CULTURAL_KEYS: readonly CulturalTendencyKey[] = Object.freeze([
  'desert_engineering',
  'maritime_trade',
  'alpine_resilience',
  'volcanic_forging',
  'origin_mysticism',
]);

const DEFAULT_CULTURAL_MEMORY: CulturalMemoryState = Object.freeze({
  desert_engineering: 0.2,
  maritime_trade: 0.2,
  alpine_resilience: 0.2,
  volcanic_forging: 0.15,
  origin_mysticism: 0.15,
  generationCount: 1,
  survivedCrisesCount: 0,
  dominantTendency: 'maritime_trade',
});

export interface FactionDiplomacyInitOptions {
  readonly seed: number;
  readonly realmId: string;
  readonly isIranShahr?: boolean;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly dominantClimateId?: KoppenClimateId;
  readonly factionCount?: number;
  readonly cooldownTicks?: number;
}

export interface DiplomacyStepInput {
  readonly tick: number;
  readonly nowMs: number;
  readonly thermalTier: ThermalTier;
  readonly economyHealth: number;
  readonly security: number;
  readonly happiness: number;
  readonly warCount: number;
  readonly alliedCount: number;
  readonly tradeCount: number;
  readonly dominantClimateId: KoppenClimateId;
  readonly culturalMemory: CulturalMemoryState;
  readonly nesyanPresence: number;
  readonly dominantPlayerSchool: CosmicSchoolId;
}

export interface DiplomacyStepResult {
  readonly evaluated: boolean;
  readonly eventCount: number;
  readonly warRelationRatio: number;
  readonly eliminatedProtectedCount: number;
  readonly activeFactionCount: number;
  readonly protectedFactionCount: number;
}

interface MutableEventSlot {
  type: DiplomaticEventType;
  tick: number;
  timestampMs: number;
  actorIdx: number;
  targetIdx: number;
  severity: number;
  stanceCode: number;
  reasonKey: string;
}

function stanceCodeToString(code: number): DiplomacyStance {
  if (code >= 0 && code < DIPLOMACY_STANCES.length) {
    return DIPLOMACY_STANCES[code];
  }
  return 'neutral';
}

function sanitizeStanceCode(code: unknown, fallback = STANCE_NEUTRAL): number {
  if (typeof code === 'number' && Number.isFinite(code)) {
    const idx = Math.floor(code);
    if (idx >= 0 && idx < DIPLOMACY_STANCES.length) return idx;
  }
  return fallback;
}

function culturalKeyToIndex(key: CulturalTendencyKey | string): number {
  for (let i = 0; i < CULTURAL_KEYS.length; i += 1) {
    if (CULTURAL_KEYS[i] === key) return i;
  }
  return 1;
}

function getCulturalWeight(mem: CulturalMemoryState, idx: number): number {
  switch (idx) {
    case 0:
      return clampFinite(mem.desert_engineering, 0, 1, 0.2);
    case 1:
      return clampFinite(mem.maritime_trade, 0, 1, 0.2);
    case 2:
      return clampFinite(mem.alpine_resilience, 0, 1, 0.2);
    case 3:
      return clampFinite(mem.volcanic_forging, 0, 1, 0.15);
    case 4:
      return clampFinite(mem.origin_mysticism, 0, 1, 0.15);
    default:
      return 0.2;
  }
}

function climateAdaptToGroupPreference(adaptKey: string): number {
  // Returns preferred Köppen group code (0:A, 1:B, 2:C, 3:D, 4:E, 5:X)
  switch (adaptKey) {
    case 'adapt_climate_thermal_forge':
      return 5;
    case 'adapt_climate_cryo_ward':
      return 4;
    case 'adapt_climate_thin_air':
      return 1;
    case 'adapt_climate_high_gravity':
      return 3;
    case 'adapt_climate_dense_fluid':
      return 0;
    default:
      return 2;
  }
}

function climateGroupIndex(climateId: KoppenClimateId): number {
  const profile = getClimateProfile(climateId);
  switch (profile.group) {
    case 'A':
      return 0;
    case 'B':
      return 1;
    case 'C':
      return 2;
    case 'D':
      return 3;
    case 'E':
      return 4;
    case 'X':
      return 5;
    default:
      return 2;
  }
}

function round3(val: number): number {
  return Math.round(clampFinite(val, -10, 10, 0) * 1000) / 1000;
}

export class FactionDiplomacyEngine {
  public readonly baseSeed: number;
  public readonly subSeed: number;
  public readonly realmId: string;
  public readonly isIranShahr: boolean;

  private readonly prng: DeterministicPrng;
  private readonly cooldownTicks: number;

  // Flat pre-allocated typed arrays (ZERO allocations per tick)
  private readonly affinityMatrix = new Float32Array(MAX_FACTION_PAIRS);
  private readonly stanceMatrix = new Uint8Array(MAX_FACTION_PAIRS);
  private readonly lastTransitionTick = new Int32Array(MAX_FACTION_PAIRS);
  private readonly inertiaAccumulator = new Float32Array(MAX_FACTION_PAIRS);
  private readonly desiredStanceBuffer = new Uint8Array(MAX_FACTION_PAIRS);

  private readonly playerAffinity = new Float32Array(MAX_ACTIVE_FACTIONS);
  private readonly playerStance = new Uint8Array(MAX_ACTIVE_FACTIONS);
  private readonly factionPower = new Float32Array(MAX_ACTIVE_FACTIONS);
  private readonly factionStability = new Float32Array(MAX_ACTIVE_FACTIONS);
  private readonly factionWarExhaustion = new Float32Array(MAX_ACTIVE_FACTIONS);
  private readonly factionEliminated = new Uint8Array(MAX_ACTIVE_FACTIONS);
  private readonly factionRebuilding = new Uint8Array(MAX_ACTIVE_FACTIONS);
  private readonly factionDefeatCount = new Uint16Array(MAX_ACTIVE_FACTIONS);
  private readonly factionStoryProtected = new Uint8Array(MAX_ACTIVE_FACTIONS);
  private readonly factionRaceIndex = new Uint8Array(MAX_ACTIVE_FACTIONS);
  private readonly factionSchool = new Uint8Array(MAX_ACTIVE_FACTIONS);
  private readonly factionCulturalIdx = new Uint8Array(MAX_ACTIVE_FACTIONS);
  private readonly factionClimatePref = new Uint8Array(MAX_ACTIVE_FACTIONS);

  // Immutable metadata arrays indexed [0..factionCount-1]
  private readonly factionIds: string[] = new Array<string>(MAX_ACTIVE_FACTIONS).fill('');
  private readonly factionArchetypes: string[] = new Array<string>(MAX_ACTIVE_FACTIONS).fill('');
  private readonly factionClimateAdapts: string[] = new Array<string>(MAX_ACTIVE_FACTIONS).fill('');

  // Pre-allocated event ring (no object creation during stepZeroAlloc)
  private readonly eventSlots: MutableEventSlot[] = new Array<MutableEventSlot>(
    MAX_BUFFERED_DIPLOMATIC_EVENTS,
  );
  private eventCount = 0;

  private factionCount: number = MAX_ACTIVE_FACTIONS;
  private protectedFactionCount = 1;
  private warRelationRatio = 0;
  private eliminatedProtectedCount = 0;

  // Pre-allocated scratch result object returned by stepZeroAlloc
  private readonly stepScratch = {
    evaluated: false,
    eventCount: 0,
    warRelationRatio: 0,
    eliminatedProtectedCount: 0,
    activeFactionCount: 0,
    protectedFactionCount: 0,
  };

  constructor(options: FactionDiplomacyInitOptions) {
    this.baseSeed = sanitizeNonNegativeInt(options.seed, 0xffffffff, 1337);
    this.subSeed = (this.baseSeed ^ DIPLOMACY_SUB_SEED_MASK) >>> 0;
    this.realmId =
      typeof options.realmId === 'string' && options.realmId.trim().length > 0
        ? options.realmId.trim()
        : 'home';
    const normalizedRealm = this.realmId.toLowerCase();
    this.isIranShahr =
      Boolean(options.isIranShahr) ||
      normalizedRealm === 'seed_23' ||
      normalizedRealm === 'iran_shahr' ||
      normalizedRealm === 'home';

    this.prng = new DeterministicPrng(this.subSeed);
    this.cooldownTicks = Math.max(
      1,
      sanitizeNonNegativeInt(options.cooldownTicks, 500, DEFAULT_DIPLOMATIC_COOLDOWN_TICKS),
    );

    const requestedCount =
      options.factionCount !== undefined
        ? Math.max(2, Math.min(MAX_ACTIVE_FACTIONS, Math.floor(clampFinite(options.factionCount, 2, MAX_ACTIVE_FACTIONS, MAX_ACTIVE_FACTIONS))))
        : MAX_ACTIVE_FACTIONS;
    this.factionCount = requestedCount;

    for (let i = 0; i < MAX_BUFFERED_DIPLOMATIC_EVENTS; i += 1) {
      this.eventSlots[i] = {
        type: 'FACTION_PACT_SIGNED',
        tick: 0,
        timestampMs: 0,
        actorIdx: 0,
        targetIdx: 1,
        severity: 0,
        stanceCode: STANCE_NEUTRAL,
        reasonKey: 'reason_diplomatic_shift',
      };
    }

    const physics = sanitizePhysicsProfile(options.physics ?? IRAN_SHAHR_PHYSICS_PROFILE);
    const initialClimate = options.dominantClimateId ?? 7;
    this.initializeFactions(physics, initialClimate);
  }

  private initializeFactions(
    physics: PlanetaryPhysicsProfile,
    dominantClimateId: KoppenClimateId,
  ): void {
    const startGroup = climateGroupIndex(dominantClimateId);
    let protectedCount = 0;

    // Seed-23 Iran-Shahr heritage slots guarantee 2 distinct key storyProtected factions
    const heritageIndices = this.isIranShahr
      ? [61, 23, 7, 19, 41, 83]
      : [
          this.prng.nextInt(0, TOTAL_RACES),
          this.prng.nextInt(0, TOTAL_RACES),
          this.prng.nextInt(0, TOTAL_RACES),
          this.prng.nextInt(0, TOTAL_RACES),
          this.prng.nextInt(0, TOTAL_RACES),
          this.prng.nextInt(0, TOTAL_RACES),
        ];

    const usedRaces = new Uint8Array(TOTAL_RACES);

    for (let i = 0; i < this.factionCount; i += 1) {
      let rIdx = heritageIndices[i] % TOTAL_RACES;
      let guard = 0;
      while (usedRaces[rIdx] === 1 && guard < TOTAL_RACES) {
        rIdx = (rIdx + 7) % TOTAL_RACES;
        guard += 1;
      }
      usedRaces[rIdx] = 1;

      const bp = generateRaceBlueprint(rIdx, physics, this.subSeed);
      const isProtected = this.isIranShahr ? i < 2 : i === 0;

      this.factionIds[i] = this.isIranShahr && i < 2
        ? `faction_iran_core_${i}`
        : `faction_${this.realmId}_${i}_${bp.raceId}`;
      this.factionArchetypes[i] = bp.archetypeKey;
      this.factionClimateAdapts[i] = bp.climateAdaptKey;
      this.factionRaceIndex[i] = bp.raceIndex;
      this.factionSchool[i] = sanitizeCosmicSchoolId(bp.preferredSchool, 0);

      // Assign distinct cultural tendency across the 5 tendencies
      const cultIdx = (i + this.prng.nextInt(0, CULTURAL_KEYS.length)) % CULTURAL_KEYS.length;
      this.factionCulturalIdx[i] = cultIdx;
      this.factionClimatePref[i] =
        isProtected && this.isIranShahr ? startGroup : climateAdaptToGroupPreference(bp.climateAdaptKey);

      this.factionStoryProtected[i] = isProtected ? 1 : 0;
      if (isProtected) protectedCount += 1;

      this.factionPower[i] = clampFinite(
        0.45 + (bp.baseHealth / 220) * 0.3 + this.prng.nextRange(-0.08, 0.12),
        0.2,
        1,
        0.55,
      );
      this.factionStability[i] = clampFinite(
        (isProtected ? 0.72 : 0.58) + this.prng.nextRange(-0.08, 0.1),
        0.3,
        1,
        0.65,
      );
      this.factionWarExhaustion[i] = 0;
      this.factionEliminated[i] = 0;
      this.factionRebuilding[i] = 0;
      this.factionDefeatCount[i] = 0;

      this.playerAffinity[i] = clampFinite(
        (isProtected ? 0.34 : 0.08) + this.prng.nextRange(-0.18, 0.2),
        -0.6,
        0.85,
        0.1,
      );
      this.playerStance[i] = this.resolveInitialPlayerStance(this.playerAffinity[i]);
    }

    this.protectedFactionCount = protectedCount;

    // Initialize symmetric 6×6 relationship matrix
    this.affinityMatrix.fill(0);
    this.stanceMatrix.fill(STANCE_NEUTRAL);
    this.lastTransitionTick.fill(-this.cooldownTicks);
    this.inertiaAccumulator.fill(0);
    this.desiredStanceBuffer.fill(STANCE_NEUTRAL);

    for (let i = 0; i < this.factionCount; i += 1) {
      this.affinityMatrix[i * MAX_ACTIVE_FACTIONS + i] = 1;
      this.stanceMatrix[i * MAX_ACTIVE_FACTIONS + i] = STANCE_ALLIED;

      for (let j = i + 1; j < this.factionCount; j += 1) {
        const sameCulture = this.factionCulturalIdx[i] === this.factionCulturalIdx[j] ? 0.16 : -0.04;
        const sameClimate = this.factionClimatePref[i] === this.factionClimatePref[j] ? 0.14 : -0.05;
        const base = clampFinite(
          sameCulture + sameClimate + this.prng.nextRange(-0.34, 0.34),
          -0.68,
          0.72,
          0,
        );
        const stance = this.resolveInitialPairStance(base);

        const idxIJ = i * MAX_ACTIVE_FACTIONS + j;
        const idxJI = j * MAX_ACTIVE_FACTIONS + i;
        this.affinityMatrix[idxIJ] = base;
        this.affinityMatrix[idxJI] = base;
        this.stanceMatrix[idxIJ] = stance;
        this.stanceMatrix[idxJI] = stance;
      }
    }

    this.warRelationRatio = this.computeWarRelationRatio();
    this.eliminatedProtectedCount = 0;
  }

  private resolveInitialPairStance(affinity: number): number {
    if (affinity >= 0.62) return STANCE_ALLIED;
    if (affinity >= 0.28) return STANCE_TRADE_PACT;
    if (affinity <= -0.58) return STANCE_WAR;
    if (affinity <= -0.26) return STANCE_RIVALRY;
    return STANCE_NEUTRAL;
  }

  private resolveInitialPlayerStance(affinity: number): number {
    if (affinity >= 0.62) return STANCE_ALLIED;
    if (affinity >= 0.28) return STANCE_TRADE_PACT;
    if (affinity <= -0.52) return STANCE_WAR;
    if (affinity <= -0.22) return STANCE_RIVALRY;
    return STANCE_NEUTRAL;
  }

  private pushEvent(
    type: DiplomaticEventType,
    tick: number,
    nowMs: number,
    actorIdx: number,
    targetIdx: number,
    severity: number,
    stanceCode: number,
    reasonKey: string,
  ): void {
    if (this.eventCount >= MAX_BUFFERED_DIPLOMATIC_EVENTS) return;
    const slot = this.eventSlots[this.eventCount];
    slot.type = type;
    slot.tick = tick;
    slot.timestampMs = nowMs;
    slot.actorIdx = actorIdx;
    slot.targetIdx = targetIdx;
    slot.severity = clampFinite(severity, 0, 1, 0.3);
    slot.stanceCode = stanceCode;
    slot.reasonKey = reasonKey;
    this.eventCount += 1;
  }

  /**
   * Zero-allocation diplomacy matrix update.
   * Evaluates 4 weighted motivation factors (economy, climate, 5 cultural memory tendencies,
   * Nesyan defensive alliance pressure), enforces Diplomatic Inertia and Anti-Global-War cap,
   * and preserves the hard `storyProtected` Canon Guard lock.
   */
  public stepZeroAlloc(input: DiplomacyStepInput): DiplomacyStepResult {
    const tick = sanitizeNonNegativeInt(input.tick, Number.MAX_SAFE_INTEGER, 0);
    const nowMs = sanitizeNonNegativeInt(input.nowMs, Number.MAX_SAFE_INTEGER, 0);
    const econ = clampFinite(input.economyHealth, 0, 1, 0.5);
    const sec = clampFinite(input.security, 0, 1, 0.5);
    const happy = clampFinite(input.happiness, 0, 1, 0.5);
    const wars = sanitizeNonNegativeInt(input.warCount, 500, 0);
    const trades = sanitizeNonNegativeInt(input.tradeCount, 500, 0);
    const nesyan = clampFinite(input.nesyanPresence, 0, 1, 0);
    const curClimateGroup = climateGroupIndex(input.dominantClimateId);
    const cultMem = input.culturalMemory ?? DEFAULT_CULTURAL_MEMORY;
    const playerSchool = sanitizeCosmicSchoolId(input.dominantPlayerSchool, 0);
    const thermalScale = input.thermalTier === 'hot' ? 0.65 : 1.0;

    this.eventCount = 0;

    // 1. Update active war ratio first to apply anti-global-war exhaustion pressure
    let warPairs = 0;
    let totalPairs = 0;
    const n = this.factionCount;
    for (let i = 0; i < n; i += 1) {
      if (this.factionEliminated[i] === 1 && this.factionStoryProtected[i] === 0) continue;
      for (let j = i + 1; j < n; j += 1) {
        if (this.factionEliminated[j] === 1 && this.factionStoryProtected[j] === 0) continue;
        totalPairs += 1;
        if (this.stanceMatrix[i * MAX_ACTIVE_FACTIONS + j] === STANCE_WAR) {
          warPairs += 1;
        }
      }
    }
    const preWarRatio = totalPairs > 0 ? warPairs / totalPairs : 0;
    const globalWarCapActive = preWarRatio >= GLOBAL_WAR_RATIO_CAP;

    // 2. Per-faction stability, player affinity & rebellion check
    const tradeBonus = clampFinite(trades * 0.008, 0, 0.04, 0);
    const warStress = clampFinite(wars * 0.012, 0, 0.05, 0);

    for (let i = 0; i < n; i += 1) {
      // Absolute Canon Guard invariant: storyProtected factions NEVER eliminated
      if (this.factionStoryProtected[i] === 1 && this.factionEliminated[i] === 1) {
        this.factionEliminated[i] = 0;
        this.factionRebuilding[i] = 1;
      }

      if (this.factionEliminated[i] === 1) continue;

      const cWeight = getCulturalWeight(cultMem, this.factionCulturalIdx[i]);
      const schoolMatch = this.factionSchool[i] === playerSchool ? 0.015 : -0.003;
      const climateMatch = this.factionClimatePref[i] === curClimateGroup ? 0.018 : -0.012;

      // Update stability (smooth bounded drift)
      const stabTarget = clampFinite(
        0.35 + econ * 0.35 + sec * 0.2 + happy * 0.15 + (climateMatch > 0 ? 0.06 : -0.05) - warStress * 2.2 - this.factionWarExhaustion[i] * 0.28,
        0.08,
        1.0,
        0.6,
      );
      this.factionStability[i] = clampFinite(
        this.factionStability[i] * 0.92 + stabTarget * 0.08,
        0.08,
        1.0,
        0.6,
      );

      // Player affinity driven by 4 factors (economy, climate, culture, Nesyan unity)
      const playerDrift =
        (econ - 0.42) * 0.025 +
        tradeBonus +
        climateMatch * 0.6 +
        (cWeight - 0.2) * 0.03 +
        nesyan * 0.04 +
        schoolMatch -
        warStress * 0.35;

      this.playerAffinity[i] = clampFinite(
        this.playerAffinity[i] + playerDrift * thermalScale,
        -1,
        1,
        0,
      );

      // Natural recovery for rebuilding protected factions
      if (this.factionRebuilding[i] === 1) {
        this.factionPower[i] = clampFinite(this.factionPower[i] + 0.012, 0.15, 1, 0.25);
        this.factionStability[i] = clampFinite(this.factionStability[i] + 0.015, 0.22, 1, 0.35);
        if (this.factionPower[i] >= 0.42 && this.factionStability[i] >= 0.48) {
          this.factionRebuilding[i] = 0;
        }
      }

      // Check internal rebellion brewing (with cooldown via diagonal cell lastTransitionTick)
      const diagIdx = i * MAX_ACTIVE_FACTIONS + i;
      const diagCooldownOk = tick - this.lastTransitionTick[diagIdx] >= this.cooldownTicks;
      if (
        diagCooldownOk &&
        this.factionStability[i] < 0.26 &&
        this.playerAffinity[i] < -0.15 &&
        this.playerStance[i] !== STANCE_REBELLION_RISK
      ) {
        this.playerStance[i] = STANCE_REBELLION_RISK;
        this.lastTransitionTick[diagIdx] = tick;
        this.pushEvent(
          'FACTION_REBELLION_BREWING',
          tick,
          nowMs,
          i,
          i,
          clampFinite(1 - this.factionStability[i], 0.3, 1, 0.7),
          STANCE_REBELLION_RISK,
          'reason_internal_unrest',
        );
      } else if (
        diagCooldownOk &&
        this.playerStance[i] === STANCE_REBELLION_RISK &&
        this.factionStability[i] >= 0.4
      ) {
        this.playerStance[i] = this.resolveInitialPlayerStance(this.playerAffinity[i]);
        this.lastTransitionTick[diagIdx] = tick;
      } else if (diagCooldownOk && this.playerStance[i] !== STANCE_REBELLION_RISK) {
        const nextPStance = this.resolveInitialPlayerStance(this.playerAffinity[i]);
        if (nextPStance !== this.playerStance[i]) {
          this.playerStance[i] = nextPStance;
          this.lastTransitionTick[diagIdx] = tick;
        }
      }
    }

    // 3. Pairwise matrix evaluation with 4-factor motivation + Diplomatic Inertia + Anti-War Cap
    for (let i = 0; i < n; i += 1) {
      if (this.factionEliminated[i] === 1) continue;
      for (let j = i + 1; j < n; j += 1) {
        if (this.factionEliminated[j] === 1) continue;

        const idx = i * MAX_ACTIVE_FACTIONS + j;
        const mirrorIdx = j * MAX_ACTIVE_FACTIONS + i;
        const curStance = this.stanceMatrix[idx];
        const curAffinity = this.affinityMatrix[idx];

        // Factor 1: Economic interest
        const econDrive = (econ - 0.38) * 0.032 + tradeBonus * 0.5;

        // Factor 2: Climate compatibility
        const iMatch = this.factionClimatePref[i] === curClimateGroup;
        const jMatch = this.factionClimatePref[j] === curClimateGroup;
        const samePref = this.factionClimatePref[i] === this.factionClimatePref[j];
        const climateDrive = (samePref ? 0.018 : -0.014) + (iMatch && jMatch ? 0.012 : -0.004);

        // Factor 3: Cultural memory alignment (5 tendencies)
        const wi = getCulturalWeight(cultMem, this.factionCulturalIdx[i]);
        const wj = getCulturalWeight(cultMem, this.factionCulturalIdx[j]);
        const sameCulture = this.factionCulturalIdx[i] === this.factionCulturalIdx[j];
        const cultureDrive = sameCulture
          ? 0.015 + Math.min(wi, wj) * 0.025
          : (0.22 - Math.abs(wi - wj)) * 0.016 - 0.005;

        // Factor 4: Nesyan threat creates strong defensive alliance pressure
        const nesyanDrive = nesyan * 0.065;

        // Deterministic micro-variance (isolated sub-seed PRNG)
        const noise = (this.prng.next() - 0.5) * 0.036;

        // External war pressure slightly cools neutral/rivalry relations, but capped
        const warPressure = curStance === STANCE_WAR
          ? 0
          : -warStress * (globalWarCapActive ? 0.0 : 0.48);

        // War exhaustion & anti-global-war ceasefire drift
        let exhaustionDrift = 0;
        if (curStance === STANCE_WAR) {
          const exBump = globalWarCapActive ? 0.085 : 0.032;
          this.factionWarExhaustion[i] = clampFinite(
            this.factionWarExhaustion[i] + exBump,
            0,
            1,
            0,
          );
          this.factionWarExhaustion[j] = clampFinite(
            this.factionWarExhaustion[j] + exBump,
            0,
            1,
            0,
          );
          const avgEx = (this.factionWarExhaustion[i] + this.factionWarExhaustion[j]) * 0.5;
          exhaustionDrift = (globalWarCapActive ? 0.095 : 0.028) + avgEx * 0.055;
        } else {
          this.factionWarExhaustion[i] = clampFinite(
            this.factionWarExhaustion[i] - 0.012,
            0,
            1,
            0,
          );
          this.factionWarExhaustion[j] = clampFinite(
            this.factionWarExhaustion[j] - 0.012,
            0,
            1,
            0,
          );
        }

        const totalDrift =
          (econDrive + climateDrive + cultureDrive + nesyanDrive + warPressure + exhaustionDrift + noise) *
          thermalScale;
        const nextAffinity = clampFinite(curAffinity + totalDrift, -1, 1, 0);
        this.affinityMatrix[idx] = nextAffinity;
        this.affinityMatrix[mirrorIdx] = nextAffinity;

        // Compute desired stance using asymmetric hysteresis thresholds
        const desiredStance = this.evaluateDesiredStance(
          curStance,
          nextAffinity,
          globalWarCapActive,
          (this.factionWarExhaustion[i] + this.factionWarExhaustion[j]) * 0.5,
        );

        const cooldownElapsed = tick - this.lastTransitionTick[idx] >= this.cooldownTicks;

        if (desiredStance === curStance) {
          this.inertiaAccumulator[idx] = Math.max(0, this.inertiaAccumulator[idx] - 0.5);
          this.desiredStanceBuffer[idx] = curStance;
          continue;
        }

        // Diplomatic Inertia: require sustained crossing + cooldown elapsed
        if (this.desiredStanceBuffer[idx] === desiredStance) {
          this.inertiaAccumulator[idx] += 1;
        } else {
          this.desiredStanceBuffer[idx] = desiredStance;
          this.inertiaAccumulator[idx] = 1;
        }

        if (!cooldownElapsed || this.inertiaAccumulator[idx] < INERTIA_SUSTAIN_THRESHOLD) {
          continue;
        }

        // Double-check global war cap immediately before declaring new war
        if (desiredStance === STANCE_WAR && curStance !== STANCE_WAR) {
          if (totalPairs > 0 && warPairs / totalPairs >= GLOBAL_WAR_RATIO_CAP) {
            // Pull back toward rivalry and emit truce seeking instead of world war
            this.inertiaAccumulator[idx] = 0;
            this.pushEvent(
              'FACTION_TRUCE_SEEKING',
              tick,
              nowMs,
              i,
              j,
              0.6,
              curStance,
              'reason_global_war_cap',
            );
            continue;
          }
          warPairs += 1;
        } else if (curStance === STANCE_WAR && desiredStance !== STANCE_WAR) {
          warPairs = Math.max(0, warPairs - 1);
        }

        // Commit transition
        this.stanceMatrix[idx] = desiredStance;
        this.stanceMatrix[mirrorIdx] = desiredStance;
        this.lastTransitionTick[idx] = tick;
        this.lastTransitionTick[mirrorIdx] = tick;
        this.inertiaAccumulator[idx] = 0;

        // Emit structured event for DynamicChronicleEngine
        const reasonKey = this.pickReasonKey(
          curStance,
          desiredStance,
          nesyan,
          econDrive,
          climateDrive,
          cultureDrive,
          globalWarCapActive,
        );

        if (desiredStance === STANCE_WAR) {
          this.pushEvent(
            'FACTION_WAR_DECLARED',
            tick,
            nowMs,
            i,
            j,
            clampFinite(Math.abs(nextAffinity), 0.4, 1, 0.7),
            desiredStance,
            reasonKey,
          );
        } else if (curStance === STANCE_WAR && desiredStance !== STANCE_WAR) {
          this.pushEvent(
            'FACTION_TRUCE_SEEKING',
            tick,
            nowMs,
            i,
            j,
            0.55,
            desiredStance,
            reasonKey,
          );
        } else if (
          (desiredStance === STANCE_ALLIED || desiredStance === STANCE_TRADE_PACT) &&
          curStance > desiredStance
        ) {
          this.pushEvent(
            'FACTION_PACT_SIGNED',
            tick,
            nowMs,
            i,
            j,
            clampFinite(nextAffinity, 0.25, 1, 0.5),
            desiredStance,
            reasonKey,
          );
        }
      }
    }

    this.warRelationRatio = totalPairs > 0 ? warPairs / totalPairs : 0;

    // Hard guarantee check for eliminatedProtectedCount (invariant ALWAYS 0)
    let elimProt = 0;
    for (let i = 0; i < n; i += 1) {
      if (this.factionStoryProtected[i] === 1 && this.factionEliminated[i] === 1) {
        this.factionEliminated[i] = 0;
        elimProt += 1;
      }
    }
    this.eliminatedProtectedCount = elimProt;

    this.stepScratch.evaluated = true;
    this.stepScratch.eventCount = this.eventCount;
    this.stepScratch.warRelationRatio = this.warRelationRatio;
    this.stepScratch.eliminatedProtectedCount = this.eliminatedProtectedCount;
    this.stepScratch.activeFactionCount = this.getActiveFactionCount();
    this.stepScratch.protectedFactionCount = this.protectedFactionCount;
    return this.stepScratch;
  }

  private evaluateDesiredStance(
    curStance: number,
    affinity: number,
    globalWarCapActive: boolean,
    avgExhaustion: number,
  ): number {
    if (curStance === STANCE_WAR) {
      if (affinity >= -0.22 || avgExhaustion >= 0.72 || globalWarCapActive) {
        return STANCE_RIVALRY;
      }
      return STANCE_WAR;
    }

    if (curStance === STANCE_ALLIED) {
      if (affinity <= 0.44) return STANCE_TRADE_PACT;
      return STANCE_ALLIED;
    }

    if (curStance === STANCE_TRADE_PACT) {
      if (affinity >= 0.62) return STANCE_ALLIED;
      if (affinity <= 0.12) return STANCE_NEUTRAL;
      return STANCE_TRADE_PACT;
    }

    if (curStance === STANCE_RIVALRY) {
      if (affinity <= -0.58 && !globalWarCapActive) return STANCE_WAR;
      if (affinity >= -0.05) return STANCE_NEUTRAL;
      return STANCE_RIVALRY;
    }

    // Neutral
    if (affinity >= 0.28) return STANCE_TRADE_PACT;
    if (affinity <= -0.26) return STANCE_RIVALRY;
    return STANCE_NEUTRAL;
  }

  private pickReasonKey(
    prevStance: number,
    nextStance: number,
    nesyan: number,
    econDrive: number,
    climateDrive: number,
    cultureDrive: number,
    globalWarCapActive: boolean,
  ): string {
    if (prevStance === STANCE_WAR && nextStance !== STANCE_WAR) {
      return globalWarCapActive ? 'reason_global_war_cap' : 'reason_war_exhaustion';
    }
    if (nextStance === STANCE_ALLIED || nextStance === STANCE_TRADE_PACT) {
      if (nesyan >= 0.35) return 'reason_nesyan_defense';
      if (econDrive >= climateDrive && econDrive >= cultureDrive) return 'reason_trade_synergy';
      return 'reason_cultural_alignment';
    }
    if (nextStance === STANCE_WAR || nextStance === STANCE_RIVALRY) {
      if (climateDrive < 0) return 'reason_climate_friction';
      return 'reason_diplomatic_shift';
    }
    return 'reason_diplomatic_shift';
  }

  /**
   * Applies a battle defeat / extreme shock to a faction.
   * **Hard Canon Guard Lock**: `storyProtected` factions can NEVER be eliminated;
   * they instead enter rebuilding/mediation mode with safe minimum power/stability.
   */
  public applyFactionDefeat(
    factionIdOrIndex: string | number,
    severity: number,
    tick: number,
    nowMs: number,
  ): { readonly eliminated: boolean; readonly enteredRebuildingMediation: boolean } {
    const idx = this.resolveFactionIndex(factionIdOrIndex);
    if (idx < 0) {
      return { eliminated: false, enteredRebuildingMediation: false };
    }

    const safeSev = clampFinite(severity, 0, 1, 0.5);
    const safeTick = sanitizeNonNegativeInt(tick, Number.MAX_SAFE_INTEGER, 0);
    const safeNow = sanitizeNonNegativeInt(nowMs, Number.MAX_SAFE_INTEGER, 0);
    this.factionDefeatCount[idx] += 1;

    const nextPower = this.factionPower[idx] - safeSev * 0.45;
    const nextStab = this.factionStability[idx] - safeSev * 0.35;

    if (this.factionStoryProtected[idx] === 1) {
      // NEVER eliminate story-protected factions!
      this.factionEliminated[idx] = 0;
      this.factionPower[idx] = clampFinite(nextPower, 0.15, 1, 0.15);
      this.factionStability[idx] = clampFinite(nextStab, 0.22, 1, 0.22);
      this.factionRebuilding[idx] = 1;
      this.pushEvent(
        'FACTION_REBUILDING_MEDIATION',
        safeTick,
        safeNow,
        idx,
        idx,
        safeSev,
        STANCE_NEUTRAL,
        'reason_protected_rebuilding_mediation',
      );
      return { eliminated: false, enteredRebuildingMediation: true };
    }

    this.factionPower[idx] = clampFinite(nextPower, 0, 1, 0);
    this.factionStability[idx] = clampFinite(nextStab, 0, 1, 0);
    if (this.factionPower[idx] <= 0.01) {
      this.factionEliminated[idx] = 1;
      // Clear war edges for eliminated non-protected faction
      for (let j = 0; j < this.factionCount; j += 1) {
        this.stanceMatrix[idx * MAX_ACTIVE_FACTIONS + j] = STANCE_NEUTRAL;
        this.stanceMatrix[j * MAX_ACTIVE_FACTIONS + idx] = STANCE_NEUTRAL;
      }
      this.warRelationRatio = this.computeWarRelationRatio();
      return { eliminated: true, enteredRebuildingMediation: false };
    }

    return { eliminated: false, enteredRebuildingMediation: false };
  }

  /**
   * Direct elimination attempt — strictly rejected for `storyProtected` factions.
   */
  public tryEliminateFaction(factionIdOrIndex: string | number): boolean {
    const idx = this.resolveFactionIndex(factionIdOrIndex);
    if (idx < 0) return false;
    if (this.factionStoryProtected[idx] === 1) {
      this.factionEliminated[idx] = 0;
      this.factionRebuilding[idx] = 1;
      return false;
    }
    this.factionEliminated[idx] = 1;
    this.warRelationRatio = this.computeWarRelationRatio();
    return true;
  }

  /**
   * Allows Architect mediation arcs to nudge bilateral affinity cleanly.
   */
  public applyMediationBoost(
    actorFactionId: string,
    targetFactionId: string,
    affinityDelta: number,
  ): boolean {
    const i = this.resolveFactionIndex(actorFactionId);
    const j = this.resolveFactionIndex(targetFactionId);
    if (i < 0 || j < 0 || i === j) return false;
    const delta = clampFinite(affinityDelta, -0.5, 0.5, 0.15);
    const idx = i * MAX_ACTIVE_FACTIONS + j;
    const mirrorIdx = j * MAX_ACTIVE_FACTIONS + i;
    const next = clampFinite(this.affinityMatrix[idx] + delta, -1, 1, 0);
    this.affinityMatrix[idx] = next;
    this.affinityMatrix[mirrorIdx] = next;
    return true;
  }

  private resolveFactionIndex(factionIdOrIndex: string | number): number {
    if (typeof factionIdOrIndex === 'number' && Number.isFinite(factionIdOrIndex)) {
      const idx = Math.floor(factionIdOrIndex);
      return idx >= 0 && idx < this.factionCount ? idx : -1;
    }
    if (typeof factionIdOrIndex === 'string') {
      for (let i = 0; i < this.factionCount; i += 1) {
        if (this.factionIds[i] === factionIdOrIndex) return i;
      }
    }
    return -1;
  }

  private computeWarRelationRatio(): number {
    let warPairs = 0;
    let totalPairs = 0;
    for (let i = 0; i < this.factionCount; i += 1) {
      if (this.factionEliminated[i] === 1 && this.factionStoryProtected[i] === 0) continue;
      for (let j = i + 1; j < this.factionCount; j += 1) {
        if (this.factionEliminated[j] === 1 && this.factionStoryProtected[j] === 0) continue;
        totalPairs += 1;
        if (this.stanceMatrix[i * MAX_ACTIVE_FACTIONS + j] === STANCE_WAR) {
          warPairs += 1;
        }
      }
    }
    return totalPairs > 0 ? warPairs / totalPairs : 0;
  }

  public getActiveFactionCount(): number {
    let count = 0;
    for (let i = 0; i < this.factionCount; i += 1) {
      if (this.factionEliminated[i] === 0 || this.factionStoryProtected[i] === 1) {
        count += 1;
      }
    }
    return count;
  }

  public getProtectedFactionCount(): number {
    return this.protectedFactionCount;
  }

  public getEliminatedProtectedCount(): number {
    return this.eliminatedProtectedCount;
  }

  public getWarRelationRatio(): number {
    return Math.round(this.warRelationRatio * 10000) / 10000;
  }

  public getPairAffinity(i: number, j: number): number {
    if (i < 0 || i >= this.factionCount || j < 0 || j >= this.factionCount) return 0;
    return this.affinityMatrix[i * MAX_ACTIVE_FACTIONS + j];
  }

  public getPairStance(i: number, j: number): DiplomacyStance {
    if (i < 0 || i >= this.factionCount || j < 0 || j >= this.factionCount) return 'neutral';
    return stanceCodeToString(this.stanceMatrix[i * MAX_ACTIVE_FACTIONS + j]);
  }

  public getLastEventCount(): number {
    return this.eventCount;
  }

  /**
   * Zero-alloc read of buffered events by index for internal engine wiring.
   */
  public getBufferedEventAt(index: number): DiplomaticEventRecord | null {
    if (index < 0 || index >= this.eventCount) return null;
    const s = this.eventSlots[index];
    return {
      type: s.type,
      tick: s.tick,
      timestampMs: s.timestampMs,
      actorFactionId: this.factionIds[s.actorIdx] ?? '',
      targetFactionId: this.factionIds[s.targetIdx] ?? '',
      severity: round3(s.severity),
      stanceAfter: stanceCodeToString(s.stanceCode),
      reasonKey: s.reasonKey,
    };
  }

  public getLastEvents(): readonly DiplomaticEventRecord[] {
    const out: DiplomaticEventRecord[] = new Array<DiplomaticEventRecord>(this.eventCount);
    for (let i = 0; i < this.eventCount; i += 1) {
      out[i] = this.getBufferedEventAt(i)!;
    }
    return out;
  }

  public getLastEventTypesFast(outIdx: number): DiplomaticEventType {
    return this.eventSlots[outIdx].type;
  }

  public getFactionIdAt(idx: number): string {
    if (idx < 0 || idx >= this.factionCount) return '';
    return this.factionIds[idx];
  }

  public getEventActorIdAt(idx: number): string {
    if (idx < 0 || idx >= this.eventCount) return '';
    return this.factionIds[this.eventSlots[idx].actorIdx] ?? '';
  }

  public getEventTargetIdAt(idx: number): string {
    if (idx < 0 || idx >= this.eventCount) return '';
    return this.factionIds[this.eventSlots[idx].targetIdx] ?? '';
  }

  public getEventSeverityAt(idx: number): number {
    if (idx < 0 || idx >= this.eventCount) return 0;
    return this.eventSlots[idx].severity;
  }

  public getFactionSummaries(): readonly FactionSummary[] {
    const out: FactionSummary[] = new Array<FactionSummary>(this.factionCount);
    for (let i = 0; i < this.factionCount; i += 1) {
      const rIdx = this.factionRaceIndex[i];
      out[i] = {
        factionId: this.factionIds[i],
        raceIndex: rIdx,
        raceId: `race_${rIdx}`,
        archetypeKey: this.factionArchetypes[i],
        climateAdaptKey: this.factionClimateAdapts[i],
        preferredSchool: sanitizeCosmicSchoolId(this.factionSchool[i], 0),
        culturalAffinity: CULTURAL_KEYS[this.factionCulturalIdx[i]] ?? 'maritime_trade',
        storyProtected: this.factionStoryProtected[i] === 1,
        power: round3(this.factionPower[i]),
        stability: round3(this.factionStability[i]),
        warExhaustion: round3(this.factionWarExhaustion[i]),
        playerAffinity: round3(this.playerAffinity[i]),
        playerStance: stanceCodeToString(this.playerStance[i]),
        eliminated: this.factionStoryProtected[i] === 1 ? false : this.factionEliminated[i] === 1,
        rebuildingMediation: this.factionRebuilding[i] === 1,
        defeatCount: this.factionDefeatCount[i],
      };
    }
    return out;
  }

  public exportCompactState(): CompactDiplomacyState {
    const factions: CompactFactionState[] = new Array<CompactFactionState>(this.factionCount);
    for (let i = 0; i < this.factionCount; i += 1) {
      factions[i] = {
        factionId: this.factionIds[i],
        raceIndex: this.factionRaceIndex[i],
        archetypeKey: this.factionArchetypes[i],
        climateAdaptKey: this.factionClimateAdapts[i],
        preferredSchool: sanitizeCosmicSchoolId(this.factionSchool[i], 0),
        culturalAffinity: CULTURAL_KEYS[this.factionCulturalIdx[i]] ?? 'maritime_trade',
        storyProtected: this.factionStoryProtected[i] === 1,
        power: round3(this.factionPower[i]),
        stability: round3(this.factionStability[i]),
        warExhaustion: round3(this.factionWarExhaustion[i]),
        playerAffinity: round3(this.playerAffinity[i]),
        playerStanceCode: this.playerStance[i],
        eliminated: this.factionStoryProtected[i] === 1 ? false : this.factionEliminated[i] === 1,
        rebuildingMediation: this.factionRebuilding[i] === 1,
        defeatCount: this.factionDefeatCount[i],
      };
    }

    const affinityMatrix = new Array<number>(MAX_FACTION_PAIRS);
    const stanceCodes = new Array<number>(MAX_FACTION_PAIRS);
    const lastTransitionTick = new Array<number>(MAX_FACTION_PAIRS);
    for (let i = 0; i < MAX_FACTION_PAIRS; i += 1) {
      affinityMatrix[i] = round3(this.affinityMatrix[i]);
      stanceCodes[i] = this.stanceMatrix[i];
      lastTransitionTick[i] = this.lastTransitionTick[i];
    }

    return {
      prngState: this.prng.getState(),
      factionCount: this.factionCount,
      factions,
      affinityMatrix,
      stanceCodes,
      lastTransitionTick,
    };
  }

  public importCompactState(raw: CompactDiplomacyState | null | undefined): boolean {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.factions)) return false;

    const count = Math.max(
      1,
      Math.min(MAX_ACTIVE_FACTIONS, Math.floor(clampFinite(raw.factionCount, 1, MAX_ACTIVE_FACTIONS, raw.factions.length))),
    );
    const safeCount = Math.min(count, raw.factions.length);
    if (safeCount <= 0) return false;

    this.prng.setState(sanitizeNonNegativeInt(raw.prngState, 0xffffffff, this.subSeed));
    this.factionCount = safeCount;

    let protCount = 0;
    for (let i = 0; i < safeCount; i += 1) {
      const f = raw.factions[i];
      if (!f || typeof f !== 'object') continue;
      const isProt = Boolean(f.storyProtected);
      if (isProt) protCount += 1;

      this.factionIds[i] =
        typeof f.factionId === 'string' && f.factionId.trim().length > 0
          ? f.factionId.trim()
          : `faction_${this.realmId}_${i}`;
      this.factionRaceIndex[i] = sanitizeNonNegativeInt(f.raceIndex, TOTAL_RACES - 1, 0);
      this.factionArchetypes[i] =
        typeof f.archetypeKey === 'string' ? f.archetypeKey : 'race_arch_builders';
      this.factionClimateAdapts[i] =
        typeof f.climateAdaptKey === 'string' ? f.climateAdaptKey : 'adapt_climate_temperate';
      this.factionSchool[i] = sanitizeCosmicSchoolId(f.preferredSchool, 0);
      this.factionCulturalIdx[i] = culturalKeyToIndex(f.culturalAffinity);
      this.factionClimatePref[i] = climateAdaptToGroupPreference(this.factionClimateAdapts[i]);
      this.factionStoryProtected[i] = isProt ? 1 : 0;
      this.factionPower[i] = clampFinite(f.power, isProt ? 0.15 : 0, 1, 0.5);
      this.factionStability[i] = clampFinite(f.stability, isProt ? 0.22 : 0, 1, 0.5);
      this.factionWarExhaustion[i] = clampFinite(f.warExhaustion, 0, 1, 0);
      this.playerAffinity[i] = clampFinite(f.playerAffinity, -1, 1, 0);
      this.playerStance[i] = sanitizeStanceCode(f.playerStanceCode, STANCE_NEUTRAL);
      // Hard Canon Guard lock on load
      this.factionEliminated[i] = isProt ? 0 : f.eliminated ? 1 : 0;
      this.factionRebuilding[i] = f.rebuildingMediation ? 1 : 0;
      this.factionDefeatCount[i] = sanitizeNonNegativeInt(f.defeatCount, 65535, 0);
    }

    this.protectedFactionCount = protCount;

    const rawAff = Array.isArray(raw.affinityMatrix) ? raw.affinityMatrix : [];
    const rawStances = Array.isArray(raw.stanceCodes) ? raw.stanceCodes : [];
    const rawTicks = Array.isArray(raw.lastTransitionTick) ? raw.lastTransitionTick : [];

    for (let i = 0; i < MAX_FACTION_PAIRS; i += 1) {
      this.affinityMatrix[i] = clampFinite(rawAff[i], -1, 1, 0);
      this.stanceMatrix[i] = sanitizeStanceCode(rawStances[i], STANCE_NEUTRAL);
      this.lastTransitionTick[i] =
        typeof rawTicks[i] === 'number' && Number.isFinite(rawTicks[i])
          ? Math.floor(rawTicks[i])
          : -this.cooldownTicks;
      this.inertiaAccumulator[i] = 0;
    }

    this.warRelationRatio = this.computeWarRelationRatio();
    this.eliminatedProtectedCount = 0;
    return true;
  }
}
