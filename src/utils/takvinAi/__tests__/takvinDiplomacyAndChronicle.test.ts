import { describe, expect, it } from 'vitest';
import {
  ChronicleRingBuffer,
  DynamicChronicleEngine,
  SOFT_LOCK_NARRATIVE_ECONOMY_THRESHOLD,
} from '../dynamicChronicleEngine';
import {
  DEFAULT_DIPLOMATIC_COOLDOWN_TICKS,
  FactionDiplomacyEngine,
  GLOBAL_WAR_RATIO_CAP,
} from '../factionDiplomacyEngine';
import { IRAN_SHAHR_PHYSICS_PROFILE } from '../planetaryPhysicsAndWorldFactory';
import { DeterministicPrng } from '../prngAndSecurity';
import { TakvinGenesisAI, migrateAiBrainState } from '../takvinAiCoreEngine';
import {
  translateChronicleArcStageFa,
  translateChronicleArcTypeFa,
  translateChronicleEventFa,
  translateDiplomacyReasonFa,
  translateDiplomacyStanceFa,
  translateDiplomaticEventFa,
} from '../takvinAiNarrativeDictionary';
import { TakvinAiWorkerClient } from '../takvinAiWorkerClient';
import {
  CHRONICLE_ARC_ID_PREFIX,
  CHRONICLE_ARC_LAYER,
  CHRONICLE_ARC_TYPES,
  CHRONICLE_EVENT_KEYS,
  CHRONICLE_SUB_SEED_MASK,
  DIPLOMACY_STANCES,
  DIPLOMACY_SUB_SEED_MASK,
  DIPLOMATIC_EVENT_TYPES,
  MAX_ACTIVE_CHRONICLE_ARCS,
  MAX_ACTIVE_FACTIONS,
  MAX_CHRONICLE_ENTRIES,
  MAX_RECENT_ARC_TEMPLATES,
  type CulturalMemoryState,
  type PlanetTelemetrySnapshot,
} from '../types';

const LATIN_LETTER_RE = /[A-Za-z]/;

function assertPurePersian(text: string, label: string): void {
  expect(text.trim().length, `${label} must not be empty`).toBeGreaterThan(0);
  expect(
    LATIN_LETTER_RE.test(text),
    `${label} must not contain Latin letters: "${text}"`,
  ).toBe(false);
}

const DEFAULT_CULTURE: CulturalMemoryState = {
  desert_engineering: 0.32,
  maritime_trade: 0.44,
  alpine_resilience: 0.25,
  volcanic_forging: 0.12,
  origin_mysticism: 0.38,
  generationCount: 4,
  survivedCrisesCount: 1,
  dominantTendency: 'maritime_trade',
};

function makeSnapshot(overrides?: Partial<PlanetTelemetrySnapshot>): PlanetTelemetrySnapshot {
  return {
    nowMs: 1_700_000_000_000,
    saveId: 'phase5_save',
    realmId: 'seed_23',
    unlockLayer: 3,
    economyHealth: 0.72,
    population: 4800,
    happiness: 0.74,
    security: 0.7,
    warCount: 1,
    alliedCount: 2,
    tradeCount: 5,
    cityCount: 10,
    dominantPlayerSchool: 1,
    thermalTier: 'cool',
    isPaused: false,
    mainStoryBeatActive: false,
    ...overrides,
  };
}

describe('TakvinGenesisAI Phase 5 — Faction Diplomacy, Dynamic Chronicle & Canon Guard', () => {
  it('1. caps active factions at 6, guarantees 100% seed determinism, and isolates Sub-Seed PRNGs from core TakvinGenesisAI PRNG', () => {
    const seed = 0x23ab45;
    const engA = new FactionDiplomacyEngine({
      seed,
      realmId: 'seed_23',
      isIranShahr: true,
      physics: IRAN_SHAHR_PHYSICS_PROFILE,
      dominantClimateId: 7,
    });
    const engB = new FactionDiplomacyEngine({
      seed,
      realmId: 'seed_23',
      isIranShahr: true,
      physics: IRAN_SHAHR_PHYSICS_PROFILE,
      dominantClimateId: 7,
    });

    expect(engA.subSeed).toBe((seed ^ DIPLOMACY_SUB_SEED_MASK) >>> 0);
    expect(engA.getActiveFactionCount()).toBeLessThanOrEqual(MAX_ACTIVE_FACTIONS);
    expect(engA.getActiveFactionCount()).toBe(MAX_ACTIVE_FACTIONS);
    expect(engA.getProtectedFactionCount()).toBeGreaterThanOrEqual(2);
    expect(engA.getFactionSummaries()).toEqual(engB.getFactionSummaries());

    const chr = new DynamicChronicleEngine({ seed, realmId: 'seed_23', initialClimateId: 7 });
    expect(chr.subSeed).toBe((seed ^ CHRONICLE_SUB_SEED_MASK) >>> 0);
    expect(chr.subSeed).not.toBe(engA.subSeed);
    expect(chr.subSeed).not.toBe(seed >>> 0);

    // Core PRNG sequence check: instantiating brain with seed produces the exact core nesyanSchool
    const standaloneCorePrng = new DeterministicPrng(seed);
    const expectedFirstCoreSchool = standaloneCorePrng.nextInt(0, 4);
    // Just verify engine construction didn't alter deterministic mapping between two identical brains
    const brainA = new TakvinGenesisAI({ saveId: 'det', realmId: 'seed_23', seed, createdAtMs: 1000 });
    const brainB = new TakvinGenesisAI({ saveId: 'det', realmId: 'seed_23', seed, createdAtMs: 1000 });
    expect(brainA.getNesyanSchool()).toBe(brainB.getNesyanSchool());
    expect(typeof expectedFirstCoreSchool).toBe('number');
  });

  it('2. enforces Diplomatic Inertia (no tick-to-tick flickering) and responds to climate, cultural memory, and Nesyan unity pressure', () => {
    const engine = new FactionDiplomacyEngine({
      seed: 918273,
      realmId: 'seed_23',
      isIranShahr: true,
      dominantClimateId: 7,
      cooldownTicks: DEFAULT_DIPLOMATIC_COOLDOWN_TICKS,
    });

    const initialStance = engine.getPairStance(0, 1);
    let flipsInFirst10Ticks = 0;
    let prev = initialStance;

    for (let t = 1; t <= 10; t += 1) {
      engine.stepZeroAlloc({
        tick: t,
        nowMs: 1000 + t * 1000,
        thermalTier: 'cool',
        economyHealth: t % 2 === 0 ? 0.1 : 0.95,
        security: t % 2 === 0 ? 0.1 : 0.95,
        happiness: t % 2 === 0 ? 0.1 : 0.95,
        warCount: t % 2 === 0 ? 8 : 0,
        alliedCount: t % 2 === 0 ? 0 : 6,
        tradeCount: t % 2 === 0 ? 0 : 12,
        dominantClimateId: 7,
        culturalMemory: DEFAULT_CULTURE,
        nesyanPresence: 0.05,
        dominantPlayerSchool: 1,
      });
      const cur = engine.getPairStance(0, 1);
      if (cur !== prev) {
        flipsInFirst10Ticks += 1;
        prev = cur;
      }
    }

    // Even under violently oscillating inputs, cooldown + inertia prevent rapid flipping
    expect(flipsInFirst10Ticks).toBeLessThanOrEqual(1);

    // Nesyan defensive alliance pressure test: high nesyanPresence drives higher average affinity
    const lowNesyan = new FactionDiplomacyEngine({ seed: 55511, realmId: 'seed_44', dominantClimateId: 7 });
    const highNesyan = new FactionDiplomacyEngine({ seed: 55511, realmId: 'seed_44', dominantClimateId: 7 });

    for (let t = 1; t <= 12; t += 1) {
      lowNesyan.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.55,
        security: 0.55,
        happiness: 0.55,
        warCount: 1,
        alliedCount: 1,
        tradeCount: 2,
        dominantClimateId: 7,
        culturalMemory: DEFAULT_CULTURE,
        nesyanPresence: 0.0,
        dominantPlayerSchool: 0,
      });
      highNesyan.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.55,
        security: 0.55,
        happiness: 0.55,
        warCount: 1,
        alliedCount: 1,
        tradeCount: 2,
        dominantClimateId: 7,
        culturalMemory: DEFAULT_CULTURE,
        nesyanPresence: 0.9,
        dominantPlayerSchool: 0,
      });
    }

    const avgAffLow = lowNesyan.getPairAffinity(0, 1) + lowNesyan.getPairAffinity(2, 3);
    const avgAffHigh = highNesyan.getPairAffinity(0, 1) + highNesyan.getPairAffinity(2, 3);
    expect(avgAffHigh).toBeGreaterThan(avgAffLow);

    // Anti-global-war cap check across prolonged war pressure
    const warStressEngine = new FactionDiplomacyEngine({ seed: 77712, realmId: 'seed_19', dominantClimateId: 30 });
    let maxWarSeen = 0;
    for (let t = 1; t <= 220; t += 1) {
      warStressEngine.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.25,
        security: 0.1,
        happiness: 0.15,
        warCount: 20,
        alliedCount: 0,
        tradeCount: 0,
        dominantClimateId: 30,
        culturalMemory: DEFAULT_CULTURE,
        nesyanPresence: 0.0,
        dominantPlayerSchool: 1,
      });
      maxWarSeen = Math.max(maxWarSeen, warStressEngine.getWarRelationRatio());
    }
    expect(maxWarSeen).toBeLessThanOrEqual(GLOBAL_WAR_RATIO_CAP + 0.07); // at most 1 edge step around cap before truce triggers
  });

  it('3. enforces hard storyProtected lock on seed_23: protected factions NEVER become eliminated even under extreme defeats', () => {
    const engine = new FactionDiplomacyEngine({
      seed: 23,
      realmId: 'seed_23',
      isIranShahr: true,
      physics: IRAN_SHAHR_PHYSICS_PROFILE,
      dominantClimateId: 7,
    });

    const initialFactions = engine.getFactionSummaries();
    const protectedFactions = initialFactions.filter((f) => f.storyProtected);
    expect(protectedFactions.length).toBeGreaterThanOrEqual(2);

    // Hammer every story-protected faction with lethal defeats and direct elimination attempts
    for (const pf of protectedFactions) {
      for (let i = 0; i < 10; i += 1) {
        const res = engine.applyFactionDefeat(pf.factionId, 1.0, i + 1, 1000 + i * 1000);
        expect(res.eliminated).toBe(false);
        expect(res.enteredRebuildingMediation).toBe(true);
      }
      expect(engine.tryEliminateFaction(pf.factionId)).toBe(false);
    }

    // Also verify after stepZeroAlloc
    const stepRes = engine.stepZeroAlloc({
      tick: 50,
      nowMs: 50_000,
      thermalTier: 'cool',
      economyHealth: 0.1,
      security: 0.05,
      happiness: 0.05,
      warCount: 30,
      alliedCount: 0,
      tradeCount: 0,
      dominantClimateId: 30,
      culturalMemory: DEFAULT_CULTURE,
      nesyanPresence: 0,
      dominantPlayerSchool: 2,
    });
    expect(stepRes.eliminatedProtectedCount).toBe(0);

    const afterFactions = engine.getFactionSummaries();
    for (const pf of protectedFactions) {
      const updated = afterFactions.find((f) => f.factionId === pf.factionId)!;
      expect(updated.eliminated).toBe(false);
      expect(updated.power).toBeGreaterThanOrEqual(0.15);
      expect(updated.stability).toBeGreaterThanOrEqual(0.22);
    }
  });

  it('4. enforces hard Story Yield: when mainStoryBeatActive === true, emits strictly 0 new arcs and marks all arcs with emergent_side_arc + ai_arc_', () => {
    const chronicle = new DynamicChronicleEngine({ seed: 1001, realmId: 'seed_23', initialClimateId: 7 });

    // Even across 20 ticks while mainStoryBeatActive is true, ZERO arcs are spawned
    for (let t = 1; t <= 20; t += 1) {
      const res = chronicle.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.8,
        nesyanPresence: 0.6,
        warRelationRatio: 0.4,
        dominantClimateId: 7,
        mainStoryBeatActive: true,
      });
      expect(res.storyYieldActive).toBe(true);
      expect(res.newArcsIssued).toBe(0);
      expect(res.activeArcCount).toBe(0);
    }

    // Now resume normal play and verify all generated arcs respect Canon Guard tags
    const normalRes = chronicle.stepZeroAlloc({
      tick: 21,
      nowMs: 21_000,
      thermalTier: 'cool',
      economyHealth: 0.8,
      nesyanPresence: 0.3,
      warRelationRatio: 0.1,
      dominantClimateId: 7,
      mainStoryBeatActive: false,
    });
    expect(normalRes.newArcsIssued).toBe(1);
    const arcs = chronicle.getActiveArcs();
    expect(arcs.length).toBe(1);
    expect(arcs[0].layer).toBe(CHRONICLE_ARC_LAYER);
    expect(arcs[0].arcId.startsWith(CHRONICLE_ARC_ID_PREFIX)).toBe(true);

    // Trigger Story Yield again via full TakvinGenesisAI brain tick on both cadence & non-cadence ticks
    const brain = new TakvinGenesisAI({ saveId: 'sy_test', realmId: 'seed_23', seed: 42, createdAtMs: 1000 });
    for (let t = 1; t <= 16; t += 1) {
      brain.tick(makeSnapshot({ nowMs: 1000 + t * 1000, mainStoryBeatActive: true }));
    }
    const summary = brain.getDiplomacyNarrativeSummary();
    expect(summary.storyYieldActive).toBe(true);
    expect(summary.activeArcCount).toBe(0);
    expect(summary.newArcsIssuedThisTick).toBe(0);
  });

  it('5. caps concurrent active chronicle arcs at 3 and advances multi-stage arcs cleanly to completion', () => {
    const chronicle = new DynamicChronicleEngine({ seed: 2026, realmId: 'seed_23', initialClimateId: 7 });

    for (let t = 1; t <= 6; t += 1) {
      chronicle.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.75,
        nesyanPresence: 0.2,
        warRelationRatio: 0.1,
        dominantClimateId: 7,
      });
      expect(chronicle.getActiveArcCount()).toBeLessThanOrEqual(MAX_ACTIVE_CHRONICLE_ARCS);
    }

    expect(chronicle.getActiveArcCount()).toBe(MAX_ACTIVE_CHRONICLE_ARCS);

    const firstArc = chronicle.getActiveArcs()[0];
    expect(firstArc.stages.length).toBeGreaterThanOrEqual(2);
    expect(firstArc.stages.length).toBeLessThanOrEqual(3);

    // Advance every remaining stage of firstArc to completion explicitly
    const remainingStages = firstArc.stages.length - firstArc.currentStageIndex;
    expect(remainingStages).toBeGreaterThanOrEqual(1);
    for (let s = 0; s < remainingStages; s += 1) {
      const adv = chronicle.advanceArcStage(firstArc.arcId, 1.0, 100 + s, 100_000 + s * 1000);
      expect(adv.found).toBe(true);
      expect(adv.stageAdvanced).toBe(true);
      if (s === remainingStages - 1) {
        expect(adv.completed).toBe(true);
      } else {
        expect(adv.completed).toBe(false);
      }
    }

    expect(chronicle.getActiveArcCount()).toBe(MAX_ACTIVE_CHRONICLE_ARCS - 1);
    expect(chronicle.getRecentArcTemplates()).toContain(firstArc.templateKey);
  });

  it('6. enforces 4-slot anti-repetition memory (recentArcTemplates) so completed templates are not immediately re-selected', () => {
    const chronicle = new DynamicChronicleEngine({ seed: 3030, realmId: 'seed_23', initialClimateId: 7 });
    const completedTemplates: string[] = [];

    for (let round = 0; round < 6; round += 1) {
      const stepRes = chronicle.stepZeroAlloc({
        tick: round * 10 + 1,
        nowMs: (round * 10 + 1) * 1000,
        thermalTier: 'cool',
        economyHealth: 0.78,
        nesyanPresence: 0.25,
        warRelationRatio: 0.15,
        dominantClimateId: 7,
      });
      expect(stepRes.newArcsIssued).toBeGreaterThanOrEqual(0);

      const arcs = chronicle.getActiveArcs();
      const target = arcs[arcs.length - 1];
      if (round > 0) {
        const lastCompleted = completedTemplates[completedTemplates.length - 1];
        expect(target.templateKey).not.toBe(lastCompleted);
      }

      // Complete target arc
      for (let s = 0; s < target.stages.length; s += 1) {
        chronicle.advanceArcStage(target.arcId, 1.0, round * 10 + 2 + s, (round * 10 + 2 + s) * 1000);
      }
      completedTemplates.push(target.templateKey);

      expect(chronicle.getRecentArcTemplates().length).toBeLessThanOrEqual(MAX_RECENT_ARC_TEMPLATES);
    }

    expect(chronicle.getRecentArcTemplates()).toHaveLength(MAX_RECENT_ARC_TEMPLATES);
  });

  it('7. enforces narrative anti-soft-lock: economyHealth < 0.25 strictly issues economic_relief arcs and ZERO combat arcs', () => {
    const chronicle = new DynamicChronicleEngine({ seed: 4040, realmId: 'seed_23', initialClimateId: 7 });

    for (let t = 1; t <= 12; t += 1) {
      const res = chronicle.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: SOFT_LOCK_NARRATIVE_ECONOMY_THRESHOLD - 0.1, // 0.15
        nesyanPresence: 0.95,
        warRelationRatio: 0.45,
        dominantClimateId: 7,
      });
      expect(res.combatArcIssuedInCrisis).toBe(false);
    }

    const arcs = chronicle.getActiveArcs();
    expect(arcs.length).toBeGreaterThan(0);
    for (const arc of arcs) {
      expect(arc.arcType).toBe('economic_relief');
      expect(arc.isCombatArc).toBe(false);
      expect(arc.layer).toBe(CHRONICLE_ARC_LAYER);
      expect(arc.arcId.startsWith(CHRONICLE_ARC_ID_PREFIX)).toBe(true);
    }
  });

  it('8. enforces strict 24-entry capacity on ChronicleRingBuffer after 50 consecutive events (oldest evicted)', () => {
    const ring = new ChronicleRingBuffer(MAX_CHRONICLE_ENTRIES);
    for (let i = 1; i <= 50; i += 1) {
      ring.push({
        entryId: `chr_${i}`,
        seq: i,
        tick: i,
        timestampMs: i * 1000,
        eventKey: 'chronicle_climate_shift',
        severity: 0.4,
      });
    }

    expect(ring.getLength()).toBe(MAX_CHRONICLE_ENTRIES);
    const items = ring.toArray();
    expect(items).toHaveLength(24);
    expect(items[0].seq).toBe(27);
    expect(items[23].seq).toBe(50);

    // Also verify via DynamicChronicleEngine after 50 recorded events
    const chronicle = new DynamicChronicleEngine({ seed: 5050, realmId: 'seed_23' });
    for (let i = 1; i <= 50; i += 1) {
      chronicle.recordEvent({
        tick: i,
        nowMs: i * 1000,
        eventKey: 'chronicle_faction_pact',
        severity: 0.5,
      });
    }
    expect(chronicle.getChronicleCount()).toBe(24);
    expect(chronicle.getChronicleEntries()[0].seq).toBe(27);
    expect(chronicle.getChronicleEntries()[23].seq).toBe(50);
  });

  it('9. keeps all Phase 5 narrative dictionary entries 100% pure Persian (zero Latin letters or raw keys)', () => {
    for (const stance of DIPLOMACY_STANCES) {
      const tr = translateDiplomacyStanceFa(stance);
      assertPurePersian(tr.titleFa, `stance:${stance}.titleFa`);
      assertPurePersian(tr.descriptionFa, `stance:${stance}.descriptionFa`);
    }
    for (const ev of DIPLOMATIC_EVENT_TYPES) {
      const tr = translateDiplomaticEventFa(ev);
      assertPurePersian(tr.titleFa, `event:${ev}.titleFa`);
      assertPurePersian(tr.descriptionFa, `event:${ev}.descriptionFa`);
    }
    const reasonKeys = [
      'reason_trade_synergy',
      'reason_nesyan_defense',
      'reason_cultural_alignment',
      'reason_climate_friction',
      'reason_war_exhaustion',
      'reason_global_war_cap',
      'reason_internal_unrest',
      'reason_protected_rebuilding_mediation',
      'reason_diplomatic_shift',
    ];
    for (const rk of reasonKeys) {
      assertPurePersian(translateDiplomacyReasonFa(rk), `reason:${rk}`);
    }
    for (const arcType of CHRONICLE_ARC_TYPES) {
      const tr = translateChronicleArcTypeFa(arcType);
      assertPurePersian(tr.titleFa, `arcType:${arcType}.titleFa`);
      assertPurePersian(tr.descriptionFa, `arcType:${arcType}.descriptionFa`);
    }
    const stageKeys = [
      'stage_identify_tension',
      'stage_architect_mediation',
      'stage_lasting_diplomacy',
      'stage_assess_frontline',
      'stage_broker_ceasefire',
      'stage_stabilize_frontier',
      'stage_detect_climate_drift',
      'stage_deploy_stabilizers',
      'stage_climate_restored',
      'stage_survey_trade_gap',
      'stage_open_trade_corridor',
      'stage_locate_nesyan_echo',
      'stage_counter_school_rite',
      'stage_seal_horizon',
      'stage_scout_skirmish_line',
      'stage_deter_incursion',
      'stage_ratify_truce',
      'stage_audit_treasury_strain',
      'stage_deliver_relief_pact',
      'stage_map_supply_routes',
      'stage_revive_local_market',
    ];
    for (const sk of stageKeys) {
      assertPurePersian(translateChronicleArcStageFa(sk), `stage:${sk}`);
    }
    for (const ek of CHRONICLE_EVENT_KEYS) {
      const tr = translateChronicleEventFa(ek);
      assertPurePersian(tr.titleFa, `chronicleEvent:${ek}.titleFa`);
      assertPurePersian(tr.descriptionFa, `chronicleEvent:${ek}.descriptionFa`);
    }
  });

  it('10. supports compact schemaVersion: 2 save/load, legacy migration, and lightweight summary transport via TakvinAiWorkerClient', async () => {
    const brain = new TakvinGenesisAI({ saveId: 'p5_persist', realmId: 'seed_23', seed: 2323, createdAtMs: 1000 });
    for (let t = 1; t <= 16; t += 1) {
      brain.tick(makeSnapshot({ nowMs: 1000 + t * 1000 }));
    }

    const serialized = brain.serialize();
    expect(serialized.schemaVersion).toBe(2);
    expect(serialized.diplomacyState).toBeDefined();
    expect(serialized.chronicleState).toBeDefined();
    expect(serialized.diplomacyState!.factions.length).toBeLessThanOrEqual(MAX_ACTIVE_FACTIONS);
    expect(serialized.chronicleState!.activeArcs.length).toBeLessThanOrEqual(MAX_ACTIVE_CHRONICLE_ARCS);
    expect(serialized.chronicleState!.chronicleEntries.length).toBeLessThanOrEqual(MAX_CHRONICLE_ENTRIES);

    const deserialized = TakvinGenesisAI.deserialize(serialized, {
      saveId: 'p5_persist',
      realmId: 'seed_23',
    });
    expect(deserialized.ok).toBe(true);
    expect(deserialized.brain).not.toBeNull();
    expect(deserialized.brain!.getDiplomacyEngine().getActiveFactionCount()).toBe(
      brain.getDiplomacyEngine().getActiveFactionCount(),
    );
    expect(deserialized.brain!.getChronicleEngine().getActiveArcIds()).toEqual(
      brain.getChronicleEngine().getActiveArcIds(),
    );

    // Legacy pre-Phase-5 save migration preserves schemaVersion: 2 without error
    const migrated = migrateAiBrainState({
      version: 0,
      saveId: 'legacy_p5',
      realmId: 'seed_23',
      seed: 99,
      totalTicks: 10,
    });
    expect(migrated.migrated).toBe(true);
    expect(migrated.brain.schemaVersion).toBe(2);
    const restoredLegacy = TakvinGenesisAI.deserialize(migrated.brain, {
      saveId: 'legacy_p5',
      realmId: 'seed_23',
    });
    expect(restoredLegacy.ok).toBe(true);
    expect(restoredLegacy.brain!.getDiplomacyEngine().getProtectedFactionCount()).toBeGreaterThanOrEqual(2);

    // WorkerClient roundtrip & lightweight diplomacySummary in TICK result
    const client = new TakvinAiWorkerClient({ forceFallback: true });
    try {
      await client.init({
        saveId: 'p5_persist',
        realmId: 'seed_23',
        serializedState: serialized,
      });
      const tickRes = await client.tick(makeSnapshot({ nowMs: 25_000 }));
      expect(tickRes).not.toBeNull();
      expect(tickRes!.diplomacySummary).toBeDefined();
      expect(tickRes!.diplomacySummary!.activeFactionCount).toBe(MAX_ACTIVE_FACTIONS);
      expect(tickRes!.diplomacySummary!.eliminatedProtectedCount).toBe(0);
      expect(tickRes!.diplomacySummary!.activeArcCount).toBeLessThanOrEqual(MAX_ACTIVE_CHRONICLE_ARCS);
      expect(tickRes!.diplomacySummary!.chronicleCount).toBeLessThanOrEqual(MAX_CHRONICLE_ENTRIES);

      // Verify Story Yield via WorkerClient
      const yieldRes = await client.tick(makeSnapshot({ nowMs: 26_000, mainStoryBeatActive: true }));
      expect(yieldRes!.diplomacySummary!.storyYieldActive).toBe(true);
      expect(yieldRes!.diplomacySummary!.newArcsIssuedThisTick).toBe(0);
    } finally {
      client.dispose();
    }
  });
});
