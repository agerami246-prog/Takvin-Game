import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORLD_SEED,
  generatePlanetBlueprint,
} from '../planetaryPhysicsAndWorldFactory';
import { RaceWeaponDoctrineEngine } from '../raceWeaponDoctrineEngine';
import { TakvinGenesisAI } from '../takvinAiCoreEngine';
import {
  WORKSHOP_INTERIOR_UI_FA,
  translateCraftingStageFa,
  translateWorkshopStationFa,
  translateWorkshopToolFa,
  translateWorkshopTypeFa,
  translateWorkshopWorkerStateFa,
} from '../takvinAiNarrativeDictionary';
import { TakvinAiWorkerClient } from '../takvinAiWorkerClient';
import {
  CRAFTING_STAGE_KEYS,
  WORKSHOP_FATIGUE_REST_THRESHOLD,
  WORKSHOP_FATIGUE_RESUME_THRESHOLD,
  WORKSHOP_INTERIOR_SUB_SEED_MASK,
  WORKSHOP_STATION_KEYS,
  WORKSHOP_TOOL_KEYS,
  WORKSHOP_TYPES,
  WORKSHOP_WORKER_STATE_KEYS,
  type PlanetTelemetrySnapshot,
} from '../types';
import {
  DEFAULT_WORKSHOP_STATIONS,
  WorkshopInteriorAiEngine,
  mapBuildingToWorkshopType,
} from '../workshopInteriorAiEngine';

const LATIN_LETTER_RE = /[A-Za-z]/;

function assertPurePersian(text: string, label: string): void {
  expect(text.trim().length, `${label} must not be empty`).toBeGreaterThan(0);
  expect(
    LATIN_LETTER_RE.test(text),
    `${label} must not contain Latin letters: "${text}"`,
  ).toBe(false);
}

function makeSnapshot(overrides?: Partial<PlanetTelemetrySnapshot>): PlanetTelemetrySnapshot {
  return {
    nowMs: 1_700_000_000_000,
    saveId: 'pack6b_save',
    realmId: 'seed_23',
    unlockLayer: 3,
    economyHealth: 0.75,
    population: 5200,
    happiness: 0.78,
    security: 0.74,
    warCount: 0,
    alliedCount: 3,
    tradeCount: 6,
    cityCount: 10,
    dominantPlayerSchool: 1,
    thermalTier: 'cool',
    isPaused: false,
    mainStoryBeatActive: false,
    ...overrides,
  };
}

describe('TakvinGenesisAI Pack 6-B — Workshop Interior Micro-Simulation', () => {
  it('1. maintains strictly zero overhead and untouched core PRNG when focusedWorkshopId === null', () => {
    const seed = 0x51c7a931;
    const engine = new WorkshopInteriorAiEngine({ seed, realmId: 'seed_23' });

    expect(engine.subSeed).toBe((seed ^ WORKSHOP_INTERIOR_SUB_SEED_MASK) >>> 0);
    expect(engine.getFocusedWorkshopId()).toBeNull();
    expect(engine.isActive()).toBe(false);
    expect(engine.step(1.0)).toBeUndefined();
    expect(engine.getSnapshot()).toBeUndefined();

    const brainA = new TakvinGenesisAI({ saveId: 's1', realmId: 'seed_23', seed, createdAtMs: 1_700_000_000_000 });
    const brainB = new TakvinGenesisAI({ saveId: 's1', realmId: 'seed_23', seed, createdAtMs: 1_700_000_000_000 });

    for (let i = 0; i < 10; i += 1) {
      const snap = makeSnapshot({ nowMs: 1_700_000_000_000 + (i + 1) * 1000 });
      brainA.tick(snap);
      brainB.tick(snap);
      expect(brainA.getWorkshopInteriorSnapshot()).toBeUndefined();
    }

    expect(brainA.serialize().checksum).toBe(brainB.serialize().checksum);
    expect(brainA.serialize().prngState).toBe(brainB.serialize().prngState);
  });

  it('2. connects directly to RaceWeaponDoctrineEngine craftingStages across all 4 workshop types and maps real repository building keys with safe fallback', () => {
    const bp23 = generatePlanetBlueprint(23, DEFAULT_WORLD_SEED);
    const doctrine = new RaceWeaponDoctrineEngine({
      seed: 0x12345678,
      realmId: 'seed_23',
      physics: bp23.physics,
      dominantClimateId: 7,
    });
    const engine = new WorkshopInteriorAiEngine({ seed: 0x12345678, realmId: 'seed_23' });

    // Every canonical workshop type links directly to blueprint craftingStages
    for (const wsType of WORKSHOP_TYPES) {
      const blueprints = doctrine.getBlueprintsForWorkshop(wsType);
      expect(blueprints.length).toBeGreaterThan(0);
      const snap = engine.enterWorkshop(`ws_${wsType}`, wsType, 2, blueprints);
      expect(snap.workshopType).toBe(wsType);
      expect(snap.stations).toHaveLength(5);
      expect(snap.stations).toEqual(DEFAULT_WORKSHOP_STATIONS);
      expect(blueprints.some((bp) => bp.doctrineId === snap.doctrineId)).toBe(true);
      const matchedBp = blueprints.find((bp) => bp.doctrineId === snap.doctrineId)!;
      expect(snap.craftingStages).toEqual(matchedBp.craftingStages);
      expect(snap.currentStageKey).toBe(matchedBp.craftingStages[0]);
      engine.exitWorkshop();
    }

    // Real repository building/workplace/device keys map cleanly
    expect(mapBuildingToWorkshopType('blacksmith')).toBe('smithy');
    expect(mapBuildingToWorkshopType('mine_shaft')).toBe('smithy');
    expect(mapBuildingToWorkshopType('craftsman_workshop')).toBe('smithy');
    expect(mapBuildingToWorkshopType('orbital_foundry')).toBe('smithy');
    expect(mapBuildingToWorkshopType('laboratory')).toBe('alchemy_lab');
    expect(mapBuildingToWorkshopType('lab')).toBe('alchemy_lab');
    expect(mapBuildingToWorkshopType('healing_house')).toBe('alchemy_lab');
    expect(mapBuildingToWorkshopType('water_mill')).toBe('alchemy_lab');
    expect(mapBuildingToWorkshopType('energy_reactor')).toBe('alchemy_lab');
    expect(mapBuildingToWorkshopType('bio_dome')).toBe('alchemy_lab');
    expect(mapBuildingToWorkshopType('school')).toBe('dao_atelier');
    expect(mapBuildingToWorkshopType('university')).toBe('dao_atelier');
    expect(mapBuildingToWorkshopType('research_nexus')).toBe('dao_atelier');
    expect(mapBuildingToWorkshopType('arts_pavilion')).toBe('arcane_loom');
    expect(mapBuildingToWorkshopType('market')).toBe('arcane_loom');
    expect(mapBuildingToWorkshopType('fishing_dock')).toBe('arcane_loom');

    // Unknown/future keys resolve deterministically to one of the 4 canonical types
    const unknownA = mapBuildingToWorkshopType('future_quantum_kiln_99');
    const unknownB = mapBuildingToWorkshopType('future_quantum_kiln_99');
    expect(WORKSHOP_TYPES).toContain(unknownA);
    expect(unknownA).toBe(unknownB);
    expect(mapBuildingToWorkshopType('')).toBe('smithy');
    expect(mapBuildingToWorkshopType(null)).toBe('smithy');
  });

  it('3. advances through all crafting stages, moves worker posX/posY smoothly between stations, and increments completedItemsCount without NaN', () => {
    const bp23 = generatePlanetBlueprint(23, DEFAULT_WORLD_SEED);
    const doctrine = new RaceWeaponDoctrineEngine({
      seed: 0x7777,
      realmId: 'seed_23',
      physics: bp23.physics,
      dominantClimateId: 7,
    });
    const engine = new WorkshopInteriorAiEngine({ seed: 0x7777, realmId: 'seed_23' });
    const blueprints = doctrine.getBlueprintsForWorkshop('smithy');
    const startSnap = engine.enterWorkshop('ws_forge_01', 'blacksmith', 3, blueprints);

    const seenStages = new Set<string>([startSnap.currentStageKey]);
    const seenPositions = new Set<string>([`${startSnap.posX.toFixed(2)},${startSnap.posY.toFixed(2)}`]);
    let completed = 0;

    for (let i = 0; i < 80; i += 1) {
      const next = engine.step(0.8);
      expect(next).toBeDefined();
      if (!next) break;
      expect(Number.isFinite(next.posX)).toBe(true);
      expect(Number.isFinite(next.posY)).toBe(true);
      expect(next.posX).toBeGreaterThanOrEqual(0);
      expect(next.posX).toBeLessThanOrEqual(1);
      expect(next.posY).toBeGreaterThanOrEqual(0);
      expect(next.posY).toBeLessThanOrEqual(1);
      expect(Number.isFinite(next.stageProgress)).toBe(true);
      expect(Number.isFinite(next.overallProgress)).toBe(true);
      expect(Number.isFinite(next.fatigue)).toBe(true);
      expect(Number.isFinite(next.morale)).toBe(true);
      seenStages.add(next.currentStageKey);
      seenPositions.add(`${next.posX.toFixed(2)},${next.posY.toFixed(2)}`);
      completed = next.completedItemsCount;
    }

    expect(seenStages.size).toBeGreaterThanOrEqual(3);
    expect(seenPositions.size).toBeGreaterThanOrEqual(4);
    expect(completed).toBeGreaterThanOrEqual(1);
  });

  it('4. triggers fatigue/rest cycle at >= 0.85, walks to rest_stool, resumes at <= 0.25, and preserves stageProgress', () => {
    const engine = new WorkshopInteriorAiEngine({ seed: 0x9abc, realmId: 'seed_23' });
    engine.enterWorkshop('ws_fatigue_test', 'blacksmith', 1);

    let enteredRest = false;
    let reachedRestStool = false;
    let resumedAfterRest = false;
    let stageIndexAtRestStart = -1;
    let stageProgressAtRestStart = -1;

    for (let i = 0; i < 160; i += 1) {
      const snap = engine.step(0.75);
      expect(snap).toBeDefined();
      if (!snap) break;

      if (!enteredRest && snap.isResting) {
        enteredRest = true;
        stageIndexAtRestStart = snap.currentStageIndex;
        stageProgressAtRestStart = snap.stageProgress;
        expect(snap.fatigue).toBeGreaterThanOrEqual(WORKSHOP_FATIGUE_REST_THRESHOLD - 0.05);
        expect(snap.targetStation).toBe('rest_stool');
      } else if (enteredRest && !resumedAfterRest && snap.isResting) {
        if (snap.currentStation === 'rest_stool') {
          reachedRestStool = true;
          expect(snap.workerStateKey).toBe('resting');
        }
        // Stage progress MUST NOT reset while resting
        expect(snap.currentStageIndex).toBe(stageIndexAtRestStart);
        expect(snap.stageProgress).toBe(stageProgressAtRestStart);
      } else if (enteredRest && reachedRestStool && !snap.isResting) {
        resumedAfterRest = true;
        expect(snap.fatigue).toBeLessThanOrEqual(WORKSHOP_FATIGUE_RESUME_THRESHOLD + 0.02);
        expect(snap.currentStageIndex).toBe(stageIndexAtRestStart);
        expect(snap.stageProgress).toBeGreaterThanOrEqual(stageProgressAtRestStart);
        break;
      }
    }

    expect(enteredRest).toBe(true);
    expect(reachedRestStool).toBe(true);
    expect(resumedAfterRest).toBe(true);
  });

  it('5. handles abrupt enter/exit mid-craft and planet switch cleanly without leaking state', () => {
    const engine = new WorkshopInteriorAiEngine({ seed: 0x3344, realmId: 'seed_23' });
    engine.enterWorkshop('ws_mid', 'laboratory', 2);
    const mid = engine.step(1.2);
    expect(mid).toBeDefined();

    const exitSummary = engine.exitWorkshop();
    expect(exitSummary.workshopId).toBe('ws_mid');
    expect(engine.getFocusedWorkshopId()).toBeNull();
    expect(engine.getSnapshot()).toBeUndefined();
    expect(engine.step(1.0)).toBeUndefined();

    // Entering a new workshop starts cleanly with zero leaked completed count or rest state
    const fresh = engine.enterWorkshop('ws_new', 'school', 1);
    expect(fresh.workshopId).toBe('ws_new');
    expect(fresh.workshopType).toBe('dao_atelier');
    expect(fresh.completedItemsCount).toBe(0);
    expect(fresh.currentStageIndex).toBe(0);
    expect(fresh.isResting).toBe(false);
  });

  it('6. guarantees 100% pure Persian dictionary strings (zero Latin / raw keys) for all workshop stations, tools, stages, states, and UI copy', () => {
    for (const station of WORKSHOP_STATION_KEYS) {
      assertPurePersian(translateWorkshopStationFa(station), `station:${station}`);
      for (const wsType of WORKSHOP_TYPES) {
        assertPurePersian(
          translateWorkshopStationFa(station, wsType),
          `station:${wsType}:${station}`,
        );
      }
    }
    for (const tool of WORKSHOP_TOOL_KEYS) {
      assertPurePersian(translateWorkshopToolFa(tool), `tool:${tool}`);
    }
    for (const stage of CRAFTING_STAGE_KEYS) {
      assertPurePersian(translateCraftingStageFa(stage), `stage:${stage}`);
    }
    for (const state of WORKSHOP_WORKER_STATE_KEYS) {
      assertPurePersian(translateWorkshopWorkerStateFa(state), `state:${state}`);
    }
    for (const wsType of WORKSHOP_TYPES) {
      const info = translateWorkshopTypeFa(wsType);
      assertPurePersian(info.titleFa, `wsType.title:${wsType}`);
      assertPurePersian(info.descriptionFa, `wsType.desc:${wsType}`);
    }
    for (const [k, val] of Object.entries(WORKSHOP_INTERIOR_UI_FA)) {
      assertPurePersian(val, `ui:${k}`);
    }
  });

  it('7. routes ENTER_WORKSHOP -> TICK (with snapshot) -> EXIT_WORKSHOP through TakvinAiWorkerClient and preserves schemaVersion: 2', async () => {
    const client = new TakvinAiWorkerClient({ forceFallback: true });
    await client.init({ saveId: 'ws_client_save', realmId: 'seed_23', seed: 0x2026 });

    const observed: Array<string | undefined> = [];
    const unsubscribe = client.subscribeWorkshopSnapshot((snap) => {
      observed.push(snap?.workshopId);
    });

    // Unfocused tick MUST omit workshopInteriorSnapshot
    const unfocusedTick = await client.tick(makeSnapshot(), 1_700_000_001_000, 1);
    expect(unfocusedTick?.workshopInteriorSnapshot).toBeUndefined();

    // Enter workshop
    const entered = await client.enterWorkshop('plot_forge_1', 'blacksmith', 3);
    expect(entered.workshopId).toBe('plot_forge_1');
    expect(entered.workshopType).toBe('smithy');

    // Focused tick MUST include live snapshot and notify subscriber
    const focusedTick = await client.tick(makeSnapshot(), 1_700_000_002_500, 1.5);
    expect(focusedTick?.workshopInteriorSnapshot).toBeDefined();
    expect(focusedTick?.workshopInteriorSnapshot?.workshopId).toBe('plot_forge_1');
    expect(observed).toContain('plot_forge_1');

    // Serialization preserves schemaVersion: 2 and stores zero workshop coordinates/arrays
    const serialized = await client.serialize();
    expect(serialized.schemaVersion).toBe(2);
    const asRecord = serialized as unknown as Record<string, unknown>;
    expect(asRecord.workshopInterior).toBeUndefined();
    expect(asRecord.focusedWorkshopId).toBeUndefined();

    // Exit restores zero-overhead unfocused mode
    const exitSummary = await client.exitWorkshop();
    expect(exitSummary.workshopId).toBe('plot_forge_1');
    const afterExitTick = await client.tick(makeSnapshot(), 1_700_000_004_000, 1);
    expect(afterExitTick?.workshopInteriorSnapshot).toBeUndefined();

    unsubscribe();
    client.dispose();
  });

  it('8. scales worker skillLevel and crafting speed with workshopLevel deterministically', () => {
    const bp23 = generatePlanetBlueprint(23, DEFAULT_WORLD_SEED);
    const doctrine = new RaceWeaponDoctrineEngine({
      seed: 0x4242,
      realmId: 'seed_23',
      physics: bp23.physics,
      dominantClimateId: 7,
    });
    const blueprints = doctrine.getBlueprintsForWorkshop('smithy');

    const engineLv1 = new WorkshopInteriorAiEngine({ seed: 0x4242, realmId: 'seed_23' });
    const engineLv5 = new WorkshopInteriorAiEngine({ seed: 0x4242, realmId: 'seed_23' });

    const startLv1 = engineLv1.enterWorkshop('ws_speed', 'blacksmith', 1, blueprints);
    const startLv5 = engineLv5.enterWorkshop('ws_speed', 'blacksmith', 5, blueprints);
    expect(startLv5.skillLevel).toBeGreaterThan(startLv1.skillLevel);

    let progressLv1 = 0;
    let progressLv5 = 0;
    for (let i = 0; i < 4; i += 1) {
      const s1 = engineLv1.step(1.0)!;
      const s5 = engineLv5.step(1.0)!;
      progressLv1 = s1.completedItemsCount + s1.overallProgress;
      progressLv5 = s5.completedItemsCount + s5.overallProgress;
    }

    expect(progressLv5).toBeGreaterThan(progressLv1);
  });
});
