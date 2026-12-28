/**
 * TakvinGenesisAI (Phase 5) — Dynamic Chronicle & Emergent Narrative Director
 *
 * - 100% pure, deterministic TypeScript; zero `eval`, zero DOM/WebGL dependencies,
 *   ZERO hardcoded Persian/English prose (structural keys only).
 * - Isolated Sub-Seed PRNG: `(seed ^ 0x9e3779) >>> 0` so core TakvinGenesisAI PRNG
 *   sequences and all prior deterministic tests remain 100% untouched.
 * - Enforces:
 *   1. Hard Canon Guard: EVERY generated arc has `layer: 'emergent_side_arc'` and
 *      prefix `ai_arc_`; NEVER touches main story flags.
 *   2. Hard Story Yield: when `mainStoryBeatActive === true`, emits strictly `0` new
 *      arcs and safely holds existing active arcs in `'waiting_story_yield'`.
 *   3. Max 3 concurrent active arcs (2–3 connected stages each).
 *   4. 4-slot anti-repetition memory (`recentArcTemplates`).
 *   5. Anti-Soft-Lock Narrative rule: when `economyHealth < 0.25`, NEVER issues war
 *      or costly combat arcs — strictly emits `arcType: 'economic_relief'`.
 *   6. Fixed 24-entry `ChronicleRingBuffer` (oldest evicted on #25).
 */

import {
  DeterministicPrng,
  clampFinite,
  sanitizeNonNegativeInt,
} from './prngAndSecurity';
import {
  CHRONICLE_ARC_ID_PREFIX,
  CHRONICLE_ARC_LAYER,
  CHRONICLE_ARC_TYPES,
  CHRONICLE_EVENT_KEYS,
  CHRONICLE_SUB_SEED_MASK,
  MAX_ACTIVE_CHRONICLE_ARCS,
  MAX_CHRONICLE_ENTRIES,
  MAX_RECENT_ARC_TEMPLATES,
  type ChronicleArcRecord,
  type ChronicleArcStage,
  type ChronicleArcStatus,
  type ChronicleArcType,
  type ChronicleEntry,
  type ChronicleEventKey,
  type CompactChronicleState,
  type DiplomaticEventType,
  type KoppenClimateId,
  type ThermalTier,
} from './types';

export const SOFT_LOCK_NARRATIVE_ECONOMY_THRESHOLD = 0.25 as const;

interface ArcTemplateDef {
  readonly templateKey: string;
  readonly arcType: ChronicleArcType;
  readonly isCombatArc: boolean;
  readonly stageRoleKeys: readonly string[];
}

const ARC_TEMPLATES: readonly ArcTemplateDef[] = Object.freeze([
  Object.freeze({
    templateKey: 'tpl_faction_mediation_border',
    arcType: 'faction_mediation',
    isCombatArc: false,
    stageRoleKeys: Object.freeze([
      'stage_identify_tension',
      'stage_architect_mediation',
      'stage_lasting_diplomacy',
    ]),
  }),
  Object.freeze({
    templateKey: 'tpl_faction_truce_accord',
    arcType: 'frontier_truce',
    isCombatArc: false,
    stageRoleKeys: Object.freeze([
      'stage_assess_frontline',
      'stage_broker_ceasefire',
      'stage_stabilize_frontier',
    ]),
  }),
  Object.freeze({
    templateKey: 'tpl_climate_aqueduct_balance',
    arcType: 'climate_stabilize',
    isCombatArc: false,
    stageRoleKeys: Object.freeze([
      'stage_detect_climate_drift',
      'stage_deploy_stabilizers',
      'stage_climate_restored',
    ]),
  }),
  Object.freeze({
    templateKey: 'tpl_trade_caravan_revival',
    arcType: 'trade_revival',
    isCombatArc: false,
    stageRoleKeys: Object.freeze([
      'stage_survey_trade_gap',
      'stage_open_trade_corridor',
    ]),
  }),
  Object.freeze({
    templateKey: 'tpl_nesyan_ward_purge',
    arcType: 'nesyan_purge',
    isCombatArc: true,
    stageRoleKeys: Object.freeze([
      'stage_locate_nesyan_echo',
      'stage_counter_school_rite',
      'stage_seal_horizon',
    ]),
  }),
  Object.freeze({
    templateKey: 'tpl_war_deterrence_skirmish',
    arcType: 'frontier_truce',
    isCombatArc: true,
    stageRoleKeys: Object.freeze([
      'stage_scout_skirmish_line',
      'stage_deter_incursion',
      'stage_ratify_truce',
    ]),
  }),
  Object.freeze({
    templateKey: 'tpl_economic_relief_grant',
    arcType: 'economic_relief',
    isCombatArc: false,
    stageRoleKeys: Object.freeze([
      'stage_audit_treasury_strain',
      'stage_deliver_relief_pact',
    ]),
  }),
  Object.freeze({
    templateKey: 'tpl_economic_relief_caravan',
    arcType: 'economic_relief',
    isCombatArc: false,
    stageRoleKeys: Object.freeze([
      'stage_map_supply_routes',
      'stage_revive_local_market',
    ]),
  }),
]);

const STANDARD_TEMPLATE_INDICES: readonly number[] = Object.freeze([0, 1, 2, 3, 4, 5]);
const ECONOMIC_RELIEF_INDICES: readonly number[] = Object.freeze([6, 7]);

const ALLOWED_ARC_TYPES: ReadonlySet<string> = new Set<string>(CHRONICLE_ARC_TYPES);
const ALLOWED_EVENT_KEYS: ReadonlySet<string> = new Set<string>(CHRONICLE_EVENT_KEYS);

/**
 * Deterministic circular ring buffer strictly capped at `MAX_CHRONICLE_ENTRIES = 24`.
 * When entry #25 is pushed, the oldest entry is evicted cleanly.
 */
export class ChronicleRingBuffer {
  public readonly capacity: number;
  private readonly slots: Array<ChronicleEntry | null>;
  private head = 0; // index of oldest entry
  private count = 0;

  constructor(capacity: number = MAX_CHRONICLE_ENTRIES) {
    this.capacity = Math.max(1, Math.min(MAX_CHRONICLE_ENTRIES, Math.floor(clampFinite(capacity, 1, MAX_CHRONICLE_ENTRIES, MAX_CHRONICLE_ENTRIES))));
    this.slots = new Array<ChronicleEntry | null>(this.capacity).fill(null);
  }

  public push(entry: ChronicleEntry): void {
    if (this.count < this.capacity) {
      const writeIdx = (this.head + this.count) % this.capacity;
      this.slots[writeIdx] = entry;
      this.count += 1;
    } else {
      // Evict oldest by overwriting head and advancing head
      this.slots[this.head] = entry;
      this.head = (this.head + 1) % this.capacity;
    }
  }

  public getLength(): number {
    return this.count;
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i += 1) {
      this.slots[i] = null;
    }
    this.head = 0;
    this.count = 0;
  }

  /** Returns entries strictly ordered oldest -> newest (max length `capacity`). */
  public toArray(): ChronicleEntry[] {
    const out = new Array<ChronicleEntry>(this.count);
    for (let i = 0; i < this.count; i += 1) {
      out[i] = this.slots[(this.head + i) % this.capacity]!;
    }
    return out;
  }

  public importEntries(entries: readonly ChronicleEntry[]): void {
    this.clear();
    if (!Array.isArray(entries)) return;
    const start = Math.max(0, entries.length - this.capacity);
    for (let i = start; i < entries.length; i += 1) {
      const e = entries[i];
      if (!e || typeof e !== 'object' || !ALLOWED_EVENT_KEYS.has(e.eventKey)) continue;
      this.push({
        entryId: typeof e.entryId === 'string' && e.entryId.length > 0 ? e.entryId : `chr_${i}`,
        seq: sanitizeNonNegativeInt(e.seq, Number.MAX_SAFE_INTEGER, i + 1),
        tick: sanitizeNonNegativeInt(e.tick, Number.MAX_SAFE_INTEGER, 0),
        timestampMs: sanitizeNonNegativeInt(e.timestampMs, Number.MAX_SAFE_INTEGER, 0),
        eventKey: e.eventKey,
        ...(typeof e.actorFactionId === 'string' && e.actorFactionId ? { actorFactionId: e.actorFactionId } : {}),
        ...(typeof e.targetFactionId === 'string' && e.targetFactionId ? { targetFactionId: e.targetFactionId } : {}),
        ...(typeof e.arcId === 'string' && e.arcId ? { arcId: e.arcId } : {}),
        ...(typeof e.climateId === 'number' && Number.isFinite(e.climateId) ? { climateId: Math.max(0, Math.floor(e.climateId)) } : {}),
        severity: clampFinite(e.severity, 0, 1, 0.3),
      });
    }
  }
}

interface MutableArcStage {
  stageIndex: number;
  roleKey: string;
  progress: number;
  targetProgress: number;
  completed: boolean;
}

interface MutableArc {
  arcId: string;
  layer: typeof CHRONICLE_ARC_LAYER;
  arcType: ChronicleArcType;
  templateKey: string;
  status: ChronicleArcStatus;
  currentStageIndex: number;
  stages: MutableArcStage[];
  sourceFactionId: string;
  targetFactionId: string;
  isCombatArc: boolean;
  createdAtTick: number;
  createdAtMs: number;
  updatedAtTick: number;
}

export interface ChronicleInitOptions {
  readonly seed: number;
  readonly realmId: string;
  readonly initialClimateId?: KoppenClimateId;
}

export interface ChronicleStepInput {
  readonly tick: number;
  readonly nowMs: number;
  readonly thermalTier: ThermalTier;
  readonly economyHealth: number;
  readonly nesyanPresence: number;
  readonly warRelationRatio: number;
  readonly dominantClimateId: KoppenClimateId;
  readonly mainStoryBeatActive?: boolean;
  readonly primaryActorFactionId?: string;
  readonly primaryTargetFactionId?: string;
}

export interface ChronicleStepResult {
  readonly evaluated: boolean;
  readonly storyYieldActive: boolean;
  readonly newArcsIssued: number;
  readonly completedArcsThisTick: number;
  readonly activeArcCount: number;
  readonly chronicleCount: number;
  readonly combatArcIssuedInCrisis: boolean;
}

function round3(value: number): number {
  return Math.round(clampFinite(value, 0, 1, 0) * 1000) / 1000;
}

export class DynamicChronicleEngine {
  public readonly baseSeed: number;
  public readonly subSeed: number;
  public readonly realmId: string;

  private readonly prng: DeterministicPrng;
  private readonly chronicleBuffer = new ChronicleRingBuffer(MAX_CHRONICLE_ENTRIES);
  private readonly activeArcs: MutableArc[] = [];
  private readonly recentArcTemplates: string[] = [];
  private readonly candidateScratch: number[] = new Array<number>(ARC_TEMPLATES.length).fill(0);

  private nextArcSeq = 1;
  private nextEntrySeq = 1;
  private lastKnownClimateId: KoppenClimateId;
  private storyYieldActive = false;
  private lastNewArcsIssued = 0;

  // Pre-allocated scratch result (zero-alloc hot path)
  private readonly stepScratch = {
    evaluated: false,
    storyYieldActive: false,
    newArcsIssued: 0,
    completedArcsThisTick: 0,
    activeArcCount: 0,
    chronicleCount: 0,
    combatArcIssuedInCrisis: false,
  };

  constructor(options: ChronicleInitOptions) {
    this.baseSeed = sanitizeNonNegativeInt(options.seed, 0xffffffff, 1337);
    this.subSeed = (this.baseSeed ^ CHRONICLE_SUB_SEED_MASK) >>> 0;
    this.realmId =
      typeof options.realmId === 'string' && options.realmId.trim().length > 0
        ? options.realmId.trim()
        : 'home';
    this.prng = new DeterministicPrng(this.subSeed);
    this.lastKnownClimateId = sanitizeNonNegativeInt(options.initialClimateId, 32, 7);
  }

  /**
   * Immediately toggles Story Yield (Canon Guard) without allocating objects.
   * Called on every tick when `mainStoryBeatActive` changes so non-cadence ticks
   * still report accurate Story Yield state.
   */
  public setStoryYieldActive(active: boolean): void {
    const next = Boolean(active);
    this.storyYieldActive = next;
    for (let i = 0; i < this.activeArcs.length; i += 1) {
      if (next) {
        this.activeArcs[i].status = 'waiting_story_yield';
      } else if (this.activeArcs[i].status === 'waiting_story_yield') {
        this.activeArcs[i].status = 'active';
      }
    }
    this.lastNewArcsIssued = 0;
  }

  /**
   * Records a structural chronicle event inside the 24-entry ring buffer.
   */
  public recordEvent(params: {
    readonly tick: number;
    readonly nowMs: number;
    readonly eventKey: ChronicleEventKey;
    readonly severity?: number;
    readonly actorFactionId?: string;
    readonly targetFactionId?: string;
    readonly arcId?: string;
    readonly climateId?: KoppenClimateId;
  }): void {
    const seq = this.nextEntrySeq;
    this.nextEntrySeq += 1;
    this.chronicleBuffer.push({
      entryId: `chr_${seq}`,
      seq,
      tick: sanitizeNonNegativeInt(params.tick, Number.MAX_SAFE_INTEGER, 0),
      timestampMs: sanitizeNonNegativeInt(params.nowMs, Number.MAX_SAFE_INTEGER, 0),
      eventKey: params.eventKey,
      ...(params.actorFactionId ? { actorFactionId: params.actorFactionId } : {}),
      ...(params.targetFactionId ? { targetFactionId: params.targetFactionId } : {}),
      ...(params.arcId ? { arcId: params.arcId } : {}),
      ...(params.climateId !== undefined && Number.isFinite(params.climateId)
        ? { climateId: Math.max(0, Math.floor(params.climateId)) }
        : {}),
      severity: round3(clampFinite(params.severity, 0, 1, 0.35)),
    });
  }

  /**
   * Feeds a diplomatic event from `FactionDiplomacyEngine` into the chronicle buffer.
   */
  public ingestDiplomaticEvent(
    eventType: DiplomaticEventType,
    tick: number,
    nowMs: number,
    actorFactionId: string,
    targetFactionId: string,
    severity: number,
  ): void {
    let key: ChronicleEventKey = 'chronicle_faction_pact';
    switch (eventType) {
      case 'FACTION_PACT_SIGNED':
        key = 'chronicle_faction_pact';
        break;
      case 'FACTION_WAR_DECLARED':
        key = 'chronicle_faction_war';
        break;
      case 'FACTION_REBELLION_BREWING':
        key = 'chronicle_faction_rebellion';
        break;
      case 'FACTION_TRUCE_SEEKING':
        key = 'chronicle_faction_truce';
        break;
      case 'FACTION_REBUILDING_MEDIATION':
        key = 'chronicle_protected_rebuilding';
        break;
    }
    this.recordEvent({
      tick,
      nowMs,
      eventKey: key,
      severity,
      actorFactionId,
      targetFactionId,
    });
  }

  /**
   * Steps the Dynamic Narrative Director under strict Canon Guard rules:
   * - `mainStoryBeatActive === true` => Story Yield (`0` new arcs, pause existing arcs).
   * - `economyHealth < 0.25` => strictly `economic_relief` arcs (ZERO combat arcs).
   * - Max `3` concurrent active arcs, `4`-slot `recentArcTemplates` anti-repetition.
   */
  public stepZeroAlloc(input: ChronicleStepInput): ChronicleStepResult {
    const tick = sanitizeNonNegativeInt(input.tick, Number.MAX_SAFE_INTEGER, 0);
    const nowMs = sanitizeNonNegativeInt(input.nowMs, Number.MAX_SAFE_INTEGER, 0);
    const econ = clampFinite(input.economyHealth, 0, 1, 0.5);
    const nesyan = clampFinite(input.nesyanPresence, 0, 1, 0);
    const warRatio = clampFinite(input.warRelationRatio, 0, 1, 0);
    const climateId = sanitizeNonNegativeInt(input.dominantClimateId, 32, this.lastKnownClimateId);
    const storyBeat = Boolean(input.mainStoryBeatActive);

    // Track major climate shifts in the 24-entry ring buffer
    if (climateId !== this.lastKnownClimateId) {
      this.lastKnownClimateId = climateId;
      this.recordEvent({
        tick,
        nowMs,
        eventKey: 'chronicle_climate_shift',
        severity: 0.45,
        climateId,
      });
    }

    // Story Yield (Canon Guard) — immediate yield, 0 new arcs emitted
    if (storyBeat) {
      this.setStoryYieldActive(true);
      this.stepScratch.evaluated = true;
      this.stepScratch.storyYieldActive = true;
      this.stepScratch.newArcsIssued = 0;
      this.stepScratch.completedArcsThisTick = 0;
      this.stepScratch.activeArcCount = this.activeArcs.length;
      this.stepScratch.chronicleCount = this.chronicleBuffer.getLength();
      this.stepScratch.combatArcIssuedInCrisis = false;
      return this.stepScratch;
    }

    if (this.storyYieldActive) {
      this.setStoryYieldActive(false);
    }

    // 1. Advance existing active arcs in-place (zero allocation)
    let completedCount = 0;
    const progressStep = input.thermalTier === 'hot' ? 0.14 : 0.22;

    for (let i = this.activeArcs.length - 1; i >= 0; i -= 1) {
      const arc = this.activeArcs[i];
      if (arc.status !== 'active') arc.status = 'active';
      const st = arc.stages[arc.currentStageIndex];
      if (!st) continue;

      st.progress = clampFinite(st.progress + progressStep, 0, st.targetProgress, st.targetProgress);
      arc.updatedAtTick = tick;

      if (st.progress >= st.targetProgress) {
        st.completed = true;
        if (arc.currentStageIndex + 1 < arc.stages.length) {
          arc.currentStageIndex += 1;
        } else {
          arc.status = 'completed';
          this.pushRecentTemplate(arc.templateKey);
          this.recordEvent({
            tick,
            nowMs,
            eventKey: 'chronicle_story_arc_completed',
            severity: 0.55,
            arcId: arc.arcId,
            actorFactionId: arc.sourceFactionId || undefined,
            targetFactionId: arc.targetFactionId || undefined,
          });
          if (arc.arcType === 'nesyan_purge') {
            this.recordEvent({
              tick,
              nowMs,
              eventKey: 'chronicle_nesyan_contained',
              severity: 0.65,
              arcId: arc.arcId,
            });
          }
          // Remove completed arc cleanly (in-place splice on tiny <=3 element array)
          this.activeArcs.splice(i, 1);
          completedCount += 1;
        }
      }
    }

    // 2. Spawn at most 1 new arc per step when below max 3 concurrent cap
    let newArcsIssued = 0;
    let combatArcIssuedInCrisis = false;
    const isEconomicCrisis = econ < SOFT_LOCK_NARRATIVE_ECONOMY_THRESHOLD;

    if (this.activeArcs.length < MAX_ACTIVE_CHRONICLE_ARCS) {
      // Soft-lock guard: purge no active arcs, only ensure NEW arcs in crisis are strictly economic_relief
      const templateIdx = this.selectNextTemplateIndex(isEconomicCrisis, nesyan, warRatio);
      const def = ARC_TEMPLATES[templateIdx];

      if (isEconomicCrisis && def.isCombatArc) {
        combatArcIssuedInCrisis = true;
      }

      const arcSeq = this.nextArcSeq;
      this.nextArcSeq += 1;
      const arcId = `${CHRONICLE_ARC_ID_PREFIX}${String(arcSeq).padStart(4, '0')}_${this.realmId}`;

      const stages: MutableArcStage[] = new Array<MutableArcStage>(def.stageRoleKeys.length);
      for (let s = 0; s < def.stageRoleKeys.length; s += 1) {
        stages[s] = {
          stageIndex: s,
          roleKey: def.stageRoleKeys[s],
          progress: 0,
          targetProgress: 1,
          completed: false,
        };
      }

      this.activeArcs.push({
        arcId,
        layer: CHRONICLE_ARC_LAYER,
        arcType: def.arcType,
        templateKey: def.templateKey,
        status: 'active',
        currentStageIndex: 0,
        stages,
        sourceFactionId: input.primaryActorFactionId ?? '',
        targetFactionId: input.primaryTargetFactionId ?? '',
        isCombatArc: def.isCombatArc,
        createdAtTick: tick,
        createdAtMs: nowMs,
        updatedAtTick: tick,
      });

      this.recordEvent({
        tick,
        nowMs,
        eventKey:
          def.arcType === 'economic_relief'
            ? 'chronicle_economic_relief_issued'
            : 'chronicle_story_arc_started',
        severity: isEconomicCrisis ? 0.35 : 0.45,
        arcId,
        actorFactionId: input.primaryActorFactionId,
        targetFactionId: input.primaryTargetFactionId,
      });

      newArcsIssued = 1;
    }

    this.lastNewArcsIssued = newArcsIssued;

    this.stepScratch.evaluated = true;
    this.stepScratch.storyYieldActive = false;
    this.stepScratch.newArcsIssued = newArcsIssued;
    this.stepScratch.completedArcsThisTick = completedCount;
    this.stepScratch.activeArcCount = this.activeArcs.length;
    this.stepScratch.chronicleCount = this.chronicleBuffer.getLength();
    this.stepScratch.combatArcIssuedInCrisis = combatArcIssuedInCrisis;
    return this.stepScratch;
  }

  private selectNextTemplateIndex(
    isEconomicCrisis: boolean,
    nesyanPresence: number,
    warRelationRatio: number,
  ): number {
    if (isEconomicCrisis) {
      // Strictly ONLY economic_relief templates (non-combat, low-cost Architect aid)
      let candCount = 0;
      for (let i = 0; i < ECONOMIC_RELIEF_INDICES.length; i += 1) {
        const idx = ECONOMIC_RELIEF_INDICES[i];
        const tplKey = ARC_TEMPLATES[idx].templateKey;
        if (!this.isTemplateActive(tplKey) && !this.isMostRecentTemplate(tplKey)) {
          this.candidateScratch[candCount] = idx;
          candCount += 1;
        }
      }
      if (candCount === 0) {
        for (let i = 0; i < ECONOMIC_RELIEF_INDICES.length; i += 1) {
          this.candidateScratch[candCount] = ECONOMIC_RELIEF_INDICES[i];
          candCount += 1;
        }
      }
      return this.candidateScratch[this.prng.nextInt(0, candCount)];
    }

    // Standard selection: strictly exclude 4-slot recentArcTemplates & currently active templates
    let candCount = 0;
    for (let i = 0; i < STANDARD_TEMPLATE_INDICES.length; i += 1) {
      const idx = STANDARD_TEMPLATE_INDICES[i];
      const def = ARC_TEMPLATES[idx];
      if (this.isTemplateInRecentMemory(def.templateKey)) continue;
      if (this.isTemplateActive(def.templateKey)) continue;
      // Weight situational relevance by pushing preferred template twice in scratch
      this.candidateScratch[candCount] = idx;
      candCount += 1;
      if (def.arcType === 'nesyan_purge' && nesyanPresence >= 0.45) {
        this.candidateScratch[candCount] = idx;
        candCount += 1;
      } else if (def.arcType === 'frontier_truce' && warRelationRatio >= 0.25) {
        this.candidateScratch[candCount] = idx;
        candCount += 1;
      }
    }

    if (candCount === 0) {
      // Relax only active exclusion if all 6 standard templates happened to be recently exhausted
      for (let i = 0; i < STANDARD_TEMPLATE_INDICES.length; i += 1) {
        const idx = STANDARD_TEMPLATE_INDICES[i];
        const def = ARC_TEMPLATES[idx];
        if (!this.isMostRecentTemplate(def.templateKey) && !this.isTemplateActive(def.templateKey)) {
          this.candidateScratch[candCount] = idx;
          candCount += 1;
        }
      }
    }

    if (candCount === 0) {
      return STANDARD_TEMPLATE_INDICES[this.prng.nextInt(0, STANDARD_TEMPLATE_INDICES.length)];
    }

    return this.candidateScratch[this.prng.nextInt(0, candCount)];
  }

  private isTemplateInRecentMemory(templateKey: string): boolean {
    for (let i = 0; i < this.recentArcTemplates.length; i += 1) {
      if (this.recentArcTemplates[i] === templateKey) return true;
    }
    return false;
  }

  private isMostRecentTemplate(templateKey: string): boolean {
    const len = this.recentArcTemplates.length;
    if (len === 0) return false;
    return this.recentArcTemplates[len - 1] === templateKey;
  }

  private isTemplateActive(templateKey: string): boolean {
    for (let i = 0; i < this.activeArcs.length; i += 1) {
      if (this.activeArcs[i].templateKey === templateKey) return true;
    }
    return false;
  }

  private pushRecentTemplate(templateKey: string): void {
    // Remove duplicate if already present so unique order moves to newest slot
    for (let i = this.recentArcTemplates.length - 1; i >= 0; i -= 1) {
      if (this.recentArcTemplates[i] === templateKey) {
        this.recentArcTemplates.splice(i, 1);
      }
    }
    this.recentArcTemplates.push(templateKey);
    while (this.recentArcTemplates.length > MAX_RECENT_ARC_TEMPLATES) {
      this.recentArcTemplates.shift();
    }
  }

  /**
   * Explicitly advances an active arc's current stage (for player choices / unit tests).
   * Respects `Story Yield` (cannot mutate while mainStoryBeatActive holds the arc).
   */
  public advanceArcStage(
    arcId: string,
    progressDelta: number,
    tick: number,
    nowMs: number,
  ): { readonly found: boolean; readonly stageAdvanced: boolean; readonly completed: boolean } {
    for (let i = 0; i < this.activeArcs.length; i += 1) {
      const arc = this.activeArcs[i];
      if (arc.arcId !== arcId) continue;
      if (this.storyYieldActive || arc.status === 'waiting_story_yield') {
        return { found: true, stageAdvanced: false, completed: false };
      }

      const delta = clampFinite(progressDelta, 0, 1, 1);
      const st = arc.stages[arc.currentStageIndex];
      st.progress = clampFinite(st.progress + delta, 0, st.targetProgress, st.targetProgress);
      arc.updatedAtTick = sanitizeNonNegativeInt(tick, Number.MAX_SAFE_INTEGER, arc.updatedAtTick);

      if (st.progress >= st.targetProgress) {
        st.completed = true;
        if (arc.currentStageIndex + 1 < arc.stages.length) {
          arc.currentStageIndex += 1;
          return { found: true, stageAdvanced: true, completed: false };
        }
        arc.status = 'completed';
        this.pushRecentTemplate(arc.templateKey);
        this.recordEvent({
          tick,
          nowMs,
          eventKey: 'chronicle_story_arc_completed',
          severity: 0.6,
          arcId: arc.arcId,
          actorFactionId: arc.sourceFactionId || undefined,
          targetFactionId: arc.targetFactionId || undefined,
        });
        this.activeArcs.splice(i, 1);
        return { found: true, stageAdvanced: true, completed: true };
      }

      return { found: true, stageAdvanced: false, completed: false };
    }
    return { found: false, stageAdvanced: false, completed: false };
  }

  public isStoryYieldActive(): boolean {
    return this.storyYieldActive;
  }

  public getLastNewArcsIssued(): number {
    return this.lastNewArcsIssued;
  }

  public getActiveArcCount(): number {
    return this.activeArcs.length;
  }

  public getActiveArcIds(): readonly string[] {
    const out = new Array<string>(this.activeArcs.length);
    for (let i = 0; i < this.activeArcs.length; i += 1) {
      out[i] = this.activeArcs[i].arcId;
    }
    return out;
  }

  public getRecentArcTemplates(): readonly string[] {
    return [...this.recentArcTemplates];
  }

  public getChronicleCount(): number {
    return this.chronicleBuffer.getLength();
  }

  public getChronicleEntries(): readonly ChronicleEntry[] {
    return this.chronicleBuffer.toArray();
  }

  public getActiveArcs(): readonly ChronicleArcRecord[] {
    const out = new Array<ChronicleArcRecord>(this.activeArcs.length);
    for (let i = 0; i < this.activeArcs.length; i += 1) {
      const a = this.activeArcs[i];
      const stages: ChronicleArcStage[] = new Array<ChronicleArcStage>(a.stages.length);
      for (let s = 0; s < a.stages.length; s += 1) {
        const st = a.stages[s];
        stages[s] = {
          stageIndex: st.stageIndex,
          roleKey: st.roleKey,
          progress: round3(st.progress),
          targetProgress: st.targetProgress,
          completed: st.completed,
        };
      }
      out[i] = {
        arcId: a.arcId,
        layer: CHRONICLE_ARC_LAYER,
        arcType: a.arcType,
        templateKey: a.templateKey,
        status: a.status,
        currentStageIndex: a.currentStageIndex,
        stages,
        ...(a.sourceFactionId ? { sourceFactionId: a.sourceFactionId } : {}),
        ...(a.targetFactionId ? { targetFactionId: a.targetFactionId } : {}),
        isCombatArc: a.isCombatArc,
        createdAtTick: a.createdAtTick,
        createdAtMs: a.createdAtMs,
        updatedAtTick: a.updatedAtTick,
      };
    }
    return out;
  }

  public exportCompactState(): CompactChronicleState {
    return {
      prngState: this.prng.getState(),
      nextArcSeq: this.nextArcSeq,
      nextEntrySeq: this.nextEntrySeq,
      activeArcs: this.getActiveArcs(),
      recentArcTemplates: [...this.recentArcTemplates],
      chronicleEntries: this.chronicleBuffer.toArray(),
    };
  }

  public importCompactState(raw: CompactChronicleState | null | undefined): boolean {
    if (!raw || typeof raw !== 'object') return false;

    this.prng.setState(sanitizeNonNegativeInt(raw.prngState, 0xffffffff, this.subSeed));
    this.nextArcSeq = Math.max(1, sanitizeNonNegativeInt(raw.nextArcSeq, Number.MAX_SAFE_INTEGER, 1));
    this.nextEntrySeq = Math.max(1, sanitizeNonNegativeInt(raw.nextEntrySeq, Number.MAX_SAFE_INTEGER, 1));

    this.activeArcs.length = 0;
    if (Array.isArray(raw.activeArcs)) {
      for (let i = 0; i < raw.activeArcs.length && this.activeArcs.length < MAX_ACTIVE_CHRONICLE_ARCS; i += 1) {
        const a = raw.activeArcs[i];
        if (!a || typeof a !== 'object') continue;
        const arcType = ALLOWED_ARC_TYPES.has(a.arcType) ? a.arcType : 'faction_mediation';
        const safeId =
          typeof a.arcId === 'string' && a.arcId.startsWith(CHRONICLE_ARC_ID_PREFIX)
            ? a.arcId
            : `${CHRONICLE_ARC_ID_PREFIX}restored_${i + 1}`;
        const rawStages = Array.isArray(a.stages) ? a.stages : [];
        if (rawStages.length < 2) continue;

        const stages: MutableArcStage[] = [];
        for (let s = 0; s < rawStages.length && s < 3; s += 1) {
          const st = rawStages[s];
          stages.push({
            stageIndex: s,
            roleKey: typeof st?.roleKey === 'string' && st.roleKey ? st.roleKey : 'stage_architect_mediation',
            progress: clampFinite(st?.progress, 0, 1, 0),
            targetProgress: 1,
            completed: Boolean(st?.completed),
          });
        }

        const safeStageIdx = Math.max(0, Math.min(stages.length - 1, sanitizeNonNegativeInt(a.currentStageIndex, stages.length - 1, 0)));
        this.activeArcs.push({
          arcId: safeId,
          layer: CHRONICLE_ARC_LAYER, // Always enforce Canon Guard layer
          arcType,
          templateKey: typeof a.templateKey === 'string' && a.templateKey ? a.templateKey : 'tpl_faction_mediation_border',
          status: a.status === 'waiting_story_yield' ? 'waiting_story_yield' : 'active',
          currentStageIndex: safeStageIdx,
          stages,
          sourceFactionId: typeof a.sourceFactionId === 'string' ? a.sourceFactionId : '',
          targetFactionId: typeof a.targetFactionId === 'string' ? a.targetFactionId : '',
          isCombatArc: arcType === 'economic_relief' ? false : Boolean(a.isCombatArc),
          createdAtTick: sanitizeNonNegativeInt(a.createdAtTick, Number.MAX_SAFE_INTEGER, 0),
          createdAtMs: sanitizeNonNegativeInt(a.createdAtMs, Number.MAX_SAFE_INTEGER, 0),
          updatedAtTick: sanitizeNonNegativeInt(a.updatedAtTick, Number.MAX_SAFE_INTEGER, 0),
        });
      }
    }

    this.recentArcTemplates.length = 0;
    if (Array.isArray(raw.recentArcTemplates)) {
      for (let i = 0; i < raw.recentArcTemplates.length; i += 1) {
        const key = raw.recentArcTemplates[i];
        if (typeof key === 'string' && key.length > 0) {
          this.pushRecentTemplate(key);
        }
      }
    }

    this.chronicleBuffer.importEntries(raw.chronicleEntries ?? []);
    return true;
  }
}
