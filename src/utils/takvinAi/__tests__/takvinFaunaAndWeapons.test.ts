import { describe, expect, it } from 'vitest';
import {
  LivingFaunaEcosystemEngine,
  MAX_WILD_PREDATOR_POP,
  MAX_WILD_PREY_POP,
  WILD_PREY_MIN_FLOOR,
} from '../livingFaunaEcosystemEngine';
import {
  DEFAULT_WORLD_SEED,
  generatePlanetBlueprint,
} from '../planetaryPhysicsAndWorldFactory';
import { SafeBehaviorVm } from '../behaviorVm';
import { DeterministicPrng } from '../prngAndSecurity';
import { RaceWeaponDoctrineEngine } from '../raceWeaponDoctrineEngine';
import { TakvinGenesisAI, migrateAiBrainState } from '../takvinAiCoreEngine';
import {
  translateCraftingStageFa,
  translateDomesticResourceFa,
  translateFaunaBehaviorFa,
  translateFaunaLayerFa,
  translateFaunaSpeciesFa,
  translateMythicalCatalystFa,
  translateMythicalStateFa,
  translateWeaponArchetypeFa,
  translateWeaponItemFa,
  translateWeaponMaterialFa,
  translateWeaponTierFa,
  translateWeaponWeaknessFa,
  translateWorkshopTypeFa,
} from '../takvinAiNarrativeDictionary';
import { TakvinAiWorkerClient } from '../takvinAiWorkerClient';
import {
  CRAFTING_STAGE_KEYS,
  DEFAULT_WEAPON_POWER_BUDGET,
  DOMESTIC_ANTI_EXTINCTION_FLOOR,
  FAUNA_BEHAVIOR_STATES,
  FAUNA_DOMESTIC_RESOURCE_KEYS,
  FAUNA_DOMESTIC_SPECIES_KEYS,
  FAUNA_LAYERS,
  FAUNA_MYTHICAL_SPECIES_KEYS,
  FAUNA_SUB_SEED_MASK,
  FAUNA_WILD_PREDATOR_KEYS,
  FAUNA_WILD_PREY_KEYS,
  MAX_MYTHICAL_SPECIES,
  MAX_WEAPON_DOCTRINES,
  MYTHICAL_CATALYST_KEYS,
  MYTHICAL_STATES,
  MYTHIC_WEAPON_POWER_BUDGET,
  WEAPON_ARCHETYPE_KEYS,
  WEAPON_DOCTRINE_SUB_SEED_MASK,
  WEAPON_ITEM_KEYS,
  WEAPON_MATERIAL_KEYS,
  WEAPON_WEAKNESS_KEYS,
  WORKSHOP_TYPES,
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

function makeSnapshot(overrides?: Partial<PlanetTelemetrySnapshot>): PlanetTelemetrySnapshot {
  return {
    nowMs: 1_700_000_000_000,
    saveId: 'pack6a_save',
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

describe('TakvinGenesisAI Pack 6-A — Living 3-Layer Fauna & Race Weapon Doctrine', () => {
  it('1. instantiates all 3 distinct fauna layers, guarantees 100% seed determinism, and isolates Sub-Seeds from core PRNG', () => {
    const seed = 0x4f1b923c;
    const bp23 = generatePlanetBlueprint(23, DEFAULT_WORLD_SEED);

    const faunaA = new LivingFaunaEcosystemEngine({
      seed,
      realmId: 'seed_23',
      physics: bp23.physics,
      dominantClimateId: 7,
      isIranShahr: true,
    });
    const faunaB = new LivingFaunaEcosystemEngine({
      seed,
      realmId: 'seed_23',
      physics: bp23.physics,
      dominantClimateId: 7,
      isIranShahr: true,
    });
    const weaponsA = new RaceWeaponDoctrineEngine({
      seed,
      realmId: 'seed_23',
      physics: bp23.physics,
      dominantClimateId: 7,
    });

    // Strict Sub-Seed isolation masks
    expect(faunaA.subSeed).toBe((seed ^ FAUNA_SUB_SEED_MASK) >>> 0);
    expect(weaponsA.subSeed).toBe((seed ^ WEAPON_DOCTRINE_SUB_SEED_MASK) >>> 0);
    expect(faunaA.subSeed).not.toBe(weaponsA.subSeed);
    expect(faunaA.subSeed).not.toBe(seed >>> 0);
    expect(weaponsA.subSeed).not.toBe(seed >>> 0);

    const descriptors = faunaA.getLayerDescriptors();
    expect(descriptors).toHaveLength(3);
    expect(descriptors.map((d) => d.layer)).toEqual(['domestic', 'wild', 'mythical']);
    expect(faunaA.getMythicalSpeciesKeys().length).toBeGreaterThanOrEqual(1);
    expect(faunaA.getMythicalSpeciesKeys().length).toBeLessThanOrEqual(MAX_MYTHICAL_SPECIES);

    // Deterministic progression with identical seed
    for (let t = 1; t <= 12; t += 1) {
      faunaA.stepZeroAlloc({
        tick: t,
        nowMs: 1000 + t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.7,
        cityCount: 8,
        population: 3000,
        dominantClimateId: 7,
      });
      faunaB.stepZeroAlloc({
        tick: t,
        nowMs: 1000 + t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.7,
        cityCount: 8,
        population: 3000,
        dominantClimateId: 7,
      });
    }
    expect(faunaA.getSummary()).toEqual(faunaB.getSummary());

    // Core PRNG sequence untouched by sub-engine construction (matches SafeBehaviorVm + initial nesyanSchool draw)
    const expectedCorePrng = new DeterministicPrng(seed);
    new SafeBehaviorVm(expectedCorePrng);
    const expectedInitialSchool = expectedCorePrng.nextInt(0, 4);
    const brain = new TakvinGenesisAI({ saveId: 'iso', realmId: 'seed_23', seed, createdAtMs: 1000 });
    expect(brain.getNesyanSchool()).toBe(expectedInitialSchool);
    expect(brain.serialize().prngState).toBe(expectedCorePrng.getState());
  });

  it('2. maintains food web stability with Anti-Extinction Floor and zero NaN even under extreme predator pressure and non-finite inputs', () => {
    const engine = new LivingFaunaEcosystemEngine({
      seed: 12345,
      realmId: 'seed_23',
      dominantClimateId: 7,
    });

    // Poison starting predator count up to cap & simulate harsh pressure for 60 steps
    engine.importCompactState({
      ...engine.exportCompactState(),
      domesticPop: DOMESTIC_ANTI_EXTINCTION_FLOOR + 5,
      wildPreyPop: 10,
      wildPredatorPop: MAX_WILD_PREDATOR_POP,
    });

    for (let t = 1; t <= 60; t += 1) {
      const s = engine.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: t % 2 === 0 ? 'cool' : 'hot',
        economyHealth: t % 7 === 0 ? Number.NaN : 0.35,
        cityCount: t % 9 === 0 ? Number.POSITIVE_INFINITY : 4,
        population: t % 11 === 0 ? -999 : 1200,
        dominantClimateId: 30,
        magmaHazardRatio: 0.85,
        predatorPressureOverride: 1.0,
      });
      expect(Number.isFinite(s.domesticPop)).toBe(true);
      expect(Number.isFinite(s.wildPreyPop)).toBe(true);
      expect(Number.isFinite(s.wildPredatorPop)).toBe(true);
      expect(Number.isFinite(s.domesticResourceYield)).toBe(true);
      expect(Number.isFinite(s.mythicalAwakeningProgress)).toBe(true);

      expect(s.domesticPop).toBeGreaterThanOrEqual(DOMESTIC_ANTI_EXTINCTION_FLOOR);
      expect(s.wildPreyPop).toBeGreaterThanOrEqual(WILD_PREY_MIN_FLOOR);
      expect(s.wildPreyPop).toBeLessThanOrEqual(MAX_WILD_PREY_POP);
      expect(s.wildPredatorPop).toBeLessThanOrEqual(MAX_WILD_PREDATOR_POP);
    }
  });

  it('3. drives mythical awakening cycle (dormant -> stirring -> awakened) from originEnergyDensity and emits mythicalCatalystKey', () => {
    const highOriginBp = generatePlanetBlueprint(23, DEFAULT_WORLD_SEED);
    const engine = new LivingFaunaEcosystemEngine({
      seed: 9876,
      realmId: 'seed_23',
      physics: { ...highOriginBp.physics, originEnergyDensity: 2.35 },
      dominantClimateId: 32,
      isIranShahr: true,
    });

    const seenStates = new Set<string>([engine.getSummary().mythicalState]);
    let unlockedCatalyst: string | null = null;

    for (let t = 1; t <= 45; t += 1) {
      const s = engine.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.75,
        cityCount: 10,
        population: 5000,
        dominantClimateId: 32,
        nesyanPresence: 0.65,
        daoLawFactor: 1.6,
      });
      seenStates.add(s.mythicalState);
      if (s.activeCatalystKey) {
        unlockedCatalyst = s.activeCatalystKey;
      }
    }

    expect(seenStates.has('dormant')).toBe(true);
    expect(seenStates.has('stirring')).toBe(true);
    expect(seenStates.has('awakened')).toBe(true);
    expect(unlockedCatalyst).not.toBeNull();
    expect(MYTHICAL_CATALYST_KEYS).toContain(unlockedCatalyst!);
  });

  it('4. enforces hard Anti-Soft-Lock & Canon Guard: zero wild or mythical city attacks when economyHealth < 0.25 or mainStoryBeatActive === true', () => {
    const bp = generatePlanetBlueprint(19, DEFAULT_WORLD_SEED);
    const engine = new LivingFaunaEcosystemEngine({
      seed: 7777,
      realmId: 'seed_19',
      physics: { ...bp.physics, originEnergyDensity: 2.4 },
      dominantClimateId: 30,
    });

    // Force peak danger state: huge predators, low prey, awakened mythical species
    engine.importCompactState({
      ...engine.exportCompactState(),
      wildPreyPop: 12,
      wildPredatorPop: MAX_WILD_PREDATOR_POP,
      myth0Awakening: 1.0,
      myth0StateCode: 2,
      myth0CatalystReady: true,
    });

    // A) economyHealth < 0.25
    for (let t = 1; t <= 50; t += 1) {
      const s = engine.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.14,
        cityCount: 3,
        population: 600,
        dominantClimateId: 30,
        nesyanPresence: 0.9,
        predatorPressureOverride: 1.0,
        mainStoryBeatActive: false,
      });
      expect(s.wildCityAttackThisTick).toBe(false);
      expect(s.mythicalCityAttackThisTick).toBe(false);
    }

    // B) mainStoryBeatActive === true (even with healthy economy)
    for (let t = 51; t <= 100; t += 1) {
      const s = engine.stepZeroAlloc({
        tick: t,
        nowMs: t * 1000,
        thermalTier: 'cool',
        economyHealth: 0.85,
        cityCount: 12,
        population: 8000,
        dominantClimateId: 30,
        nesyanPresence: 0.9,
        predatorPressureOverride: 1.0,
        mainStoryBeatActive: true,
      });
      expect(s.wildCityAttackThisTick).toBe(false);
      expect(s.mythicalCityAttackThisTick).toBe(false);
    }

    expect(engine.getSummary().blockedAttacksByGuard).toBeGreaterThan(0);

    // Also verify via TakvinGenesisAI brain across both cadence and non-cadence ticks
    const brain = new TakvinGenesisAI({ saveId: 'guard6a', realmId: 'seed_23', seed: 101, createdAtMs: 1000 });
    for (let t = 1; t <= 24; t += 1) {
      brain.tick(makeSnapshot({ nowMs: 1000 + t * 1000, economyHealth: 0.15, mainStoryBeatActive: true }));
      const sum = brain.getFaunaSummary();
      expect(sum.wildCityAttackThisTick).toBe(false);
      expect(sum.mythicalCityAttackThisTick).toBe(false);
    }
  });

  it('5. adapts race weapon doctrines to real planetary physics across seed_3 (high-G), seed_23 (temperate), and seed_19 (volcanic)', () => {
    const bp3 = generatePlanetBlueprint(3, DEFAULT_WORLD_SEED);
    const bp23 = generatePlanetBlueprint(23, DEFAULT_WORLD_SEED);
    const bp19 = generatePlanetBlueprint(19, DEFAULT_WORLD_SEED);

    const eng3 = new RaceWeaponDoctrineEngine({
      seed: 42,
      realmId: bp3.planetId,
      physics: bp3.physics,
      dominantClimateId: 29,
    });
    const eng23 = new RaceWeaponDoctrineEngine({
      seed: 42,
      realmId: bp23.planetId,
      physics: bp23.physics,
      dominantClimateId: 7,
    });
    const eng19 = new RaceWeaponDoctrineEngine({
      seed: 42,
      realmId: bp19.planetId,
      physics: bp19.physics,
      dominantClimateId: 30,
    });

    const sum3 = eng3.getSummary();
    const sum23 = eng23.getSummary();
    const sum19 = eng19.getSummary();

    expect(sum3.dominantArchetype).toBe('heavy_kinetic');
    expect(sum19.dominantArchetype).toBe('volcanic_blade');
    expect(sum23.dominantArchetype).not.toBe('heavy_kinetic');
    expect(sum23.dominantArchetype).not.toBe('volcanic_blade');

    // Also verify mythic catalyst unlocks mythic_forged tier cleanly
    const beforeMythic = eng23.getSummary().mythicForgedCount;
    expect(beforeMythic).toBe(0);
    const afterMythic = eng23.stepZeroAlloc({
      tick: 3,
      thermalTier: 'cool',
      dominantClimateId: 7,
      culturalMemory: {
        desert_engineering: 0.2,
        maritime_trade: 0.35,
        alpine_resilience: 0.2,
        volcanic_forging: 0.1,
        origin_mysticism: 0.5,
        generationCount: 5,
        survivedCrisesCount: 2,
        dominantTendency: 'origin_mysticism',
      },
      activeCatalystKey: 'catalyst_ember_feather',
    });
    expect(afterMythic.mythicForgedCount).toBeGreaterThan(0);
    const mythicBp = eng23.getDoctrines().find((d) => d.mythicForged)!;
    expect(mythicBp.tier).toBe('mythic_forged');
    expect(mythicBp.catalystKey).toBe('catalyst_ember_feather');
    expect(mythicBp.materialKey).toBe('mat_mythic_catalyst_alloy');
  });

  it('6. strictly enforces weapon powerBudget caps and emits valid workshopType + 3-5 craftingStages for Pack 6-B', () => {
    const bp23 = generatePlanetBlueprint(23, DEFAULT_WORLD_SEED);
    const engine = new RaceWeaponDoctrineEngine({
      seed: 888,
      realmId: 'seed_23',
      physics: bp23.physics,
      dominantClimateId: 7,
    });

    const stdDocs = engine.getDoctrines();
    expect(stdDocs.length).toBeGreaterThan(0);
    expect(stdDocs.length).toBeLessThanOrEqual(MAX_WEAPON_DOCTRINES);

    for (const d of stdDocs) {
      const exactSum = d.damageRating + d.rangeRating + d.precisionRating + d.resonanceRating;
      expect(d.totalPowerCost).toBe(exactSum);
      expect(d.powerBudget).toBe(DEFAULT_WEAPON_POWER_BUDGET);
      expect(d.totalPowerCost).toBeLessThanOrEqual(d.powerBudget);
      expect(d.upkeepCost).toBeGreaterThan(0);
      expect(WORKSHOP_TYPES).toContain(d.workshopType);
      expect(d.craftingStages.length).toBeGreaterThanOrEqual(3);
      expect(d.craftingStages.length).toBeLessThanOrEqual(5);
      for (const st of d.craftingStages) {
        expect(CRAFTING_STAGE_KEYS).toContain(st);
      }
    }

    // Mythic forged upgrade must obey MYTHIC_WEAPON_POWER_BUDGET cap
    engine.stepZeroAlloc({
      tick: 3,
      thermalTier: 'cool',
      dominantClimateId: 7,
      culturalMemory: {
        desert_engineering: 0.2,
        maritime_trade: 0.2,
        alpine_resilience: 0.2,
        volcanic_forging: 0.2,
        origin_mysticism: 0.4,
        generationCount: 6,
        survivedCrisesCount: 3,
        dominantTendency: 'origin_mysticism',
      },
      activeCatalystKey: 'catalyst_origin_antler',
    });

    const mythicDocs = engine.getDoctrines();
    for (const d of mythicDocs) {
      const exactSum = d.damageRating + d.rangeRating + d.precisionRating + d.resonanceRating;
      expect(d.totalPowerCost).toBe(exactSum);
      const expectedCap = d.mythicForged ? MYTHIC_WEAPON_POWER_BUDGET : DEFAULT_WEAPON_POWER_BUDGET;
      expect(d.powerBudget).toBe(expectedCap);
      expect(d.totalPowerCost).toBeLessThanOrEqual(expectedCap);
    }
    expect(engine.getSummary().budgetCompliant).toBe(true);
  });

  it('7. keeps every Pack 6-A narrative dictionary entry 100% pure Persian (zero Latin letters or raw keys)', () => {
    for (const layer of FAUNA_LAYERS) {
      assertPurePersian(translateFaunaLayerFa(layer), `layer:${layer}`);
    }
    for (const beh of FAUNA_BEHAVIOR_STATES) {
      const tr = translateFaunaBehaviorFa(beh);
      assertPurePersian(tr.titleFa, `behavior:${beh}.titleFa`);
      assertPurePersian(tr.descriptionFa, `behavior:${beh}.descriptionFa`);
    }
    for (const st of MYTHICAL_STATES) {
      assertPurePersian(translateMythicalStateFa(st), `mythState:${st}`);
    }
    const allSpecies = [
      ...FAUNA_DOMESTIC_SPECIES_KEYS,
      ...FAUNA_WILD_PREY_KEYS,
      ...FAUNA_WILD_PREDATOR_KEYS,
      ...FAUNA_MYTHICAL_SPECIES_KEYS,
    ];
    for (const sp of allSpecies) {
      const tr = translateFaunaSpeciesFa(sp);
      assertPurePersian(tr.titleFa, `species:${sp}.titleFa`);
      assertPurePersian(tr.descriptionFa, `species:${sp}.descriptionFa`);
    }
    for (const res of FAUNA_DOMESTIC_RESOURCE_KEYS) {
      assertPurePersian(translateDomesticResourceFa(res), `resource:${res}`);
    }
    for (const cat of MYTHICAL_CATALYST_KEYS) {
      const tr = translateMythicalCatalystFa(cat);
      assertPurePersian(tr.titleFa, `catalyst:${cat}.titleFa`);
      assertPurePersian(tr.descriptionFa, `catalyst:${cat}.descriptionFa`);
    }
    for (const arch of WEAPON_ARCHETYPE_KEYS) {
      const tr = translateWeaponArchetypeFa(arch);
      assertPurePersian(tr.titleFa, `weaponArch:${arch}.titleFa`);
      assertPurePersian(tr.descriptionFa, `weaponArch:${arch}.descriptionFa`);
    }
    for (const wpn of WEAPON_ITEM_KEYS) {
      const tr = translateWeaponItemFa(wpn);
      assertPurePersian(tr.titleFa, `weapon:${wpn}.titleFa`);
      assertPurePersian(tr.descriptionFa, `weapon:${wpn}.descriptionFa`);
    }
    for (const mat of WEAPON_MATERIAL_KEYS) {
      assertPurePersian(translateWeaponMaterialFa(mat), `material:${mat}`);
    }
    for (const wk of WEAPON_WEAKNESS_KEYS) {
      assertPurePersian(translateWeaponWeaknessFa(wk), `weakness:${wk}`);
    }
    for (const tier of ['standard', 'masterwork', 'mythic_forged'] as const) {
      assertPurePersian(translateWeaponTierFa(tier), `tier:${tier}`);
    }
    for (const ws of WORKSHOP_TYPES) {
      const tr = translateWorkshopTypeFa(ws);
      assertPurePersian(tr.titleFa, `workshop:${ws}.titleFa`);
      assertPurePersian(tr.descriptionFa, `workshop:${ws}.descriptionFa`);
    }
    for (const stage of CRAFTING_STAGE_KEYS) {
      assertPurePersian(translateCraftingStageFa(stage), `stage:${stage}`);
    }
  });

  it('8. supports compact schemaVersion: 2 save/load roundtrip and legacy pre-Pack-6A save migration', () => {
    const brain = new TakvinGenesisAI({ saveId: 'p6a_persist', realmId: 'seed_23', seed: 2306, createdAtMs: 1000 });
    for (let t = 1; t <= 18; t += 1) {
      brain.tick(makeSnapshot({ nowMs: 1000 + t * 1000, economyHealth: 0.72 }));
    }

    const serialized = brain.serialize();
    expect(serialized.schemaVersion).toBe(2);
    expect(serialized.faunaState).toBeDefined();
    expect(serialized.weaponDoctrineState).toBeDefined();
    expect(serialized.faunaState!.domesticPop).toBeGreaterThanOrEqual(DOMESTIC_ANTI_EXTINCTION_FLOOR);

    const restored = TakvinGenesisAI.deserialize(serialized, {
      saveId: 'p6a_persist',
      realmId: 'seed_23',
    });
    expect(restored.ok).toBe(true);
    expect(restored.brain).not.toBeNull();
    expect(restored.brain!.getFaunaSummary().domesticPop).toBe(brain.getFaunaSummary().domesticPop);
    expect(restored.brain!.getFaunaSummary().wildPreyPop).toBe(brain.getFaunaSummary().wildPreyPop);
    expect(restored.brain!.getWeaponDoctrineSummary().activeDoctrineCount).toBe(
      brain.getWeaponDoctrineSummary().activeDoctrineCount,
    );

    // Legacy save without faunaState/weaponDoctrineState migrates safely to schemaVersion: 2
    const migrated = migrateAiBrainState({
      version: 0,
      saveId: 'legacy_p6a',
      realmId: 'seed_23',
      seed: 123,
      totalTicks: 5,
    });
    expect(migrated.migrated).toBe(true);
    expect(migrated.brain.schemaVersion).toBe(2);
    const restoredLegacy = TakvinGenesisAI.deserialize(migrated.brain, {
      saveId: 'legacy_p6a',
      realmId: 'seed_23',
    });
    expect(restoredLegacy.ok).toBe(true);
    expect(restoredLegacy.brain!.getFaunaSummary().domesticPop).toBeGreaterThanOrEqual(
      DOMESTIC_ANTI_EXTINCTION_FLOOR,
    );
    expect(restoredLegacy.brain!.getWeaponDoctrineSummary().budgetCompliant).toBe(true);
  });

  it('9. transports lightweight faunaSummary and weaponDoctrineSummary through TakvinAiWorkerClient without error', async () => {
    const client = new TakvinAiWorkerClient({ forceFallback: true });
    try {
      await client.init({
        saveId: 'worker_p6a',
        realmId: 'seed_23',
        seed: 6060,
        createdAtMs: 1000,
      });

      const resCool = await client.tick(makeSnapshot({ nowMs: 2000, thermalTier: 'cool' }));
      expect(resCool).not.toBeNull();
      expect(resCool!.faunaSummary).toBeDefined();
      expect(resCool!.weaponDoctrineSummary).toBeDefined();
      expect(resCool!.faunaSummary!.domesticPop).toBeGreaterThanOrEqual(DOMESTIC_ANTI_EXTINCTION_FLOOR);
      expect(resCool!.weaponDoctrineSummary!.activeDoctrineCount).toBeGreaterThan(0);
      expect(resCool!.weaponDoctrineSummary!.budgetCompliant).toBe(true);

      // Verify Story Yield + hot cadence safety via WorkerClient
      const resGuard = await client.tick(
        makeSnapshot({ nowMs: 3000, thermalTier: 'hot', economyHealth: 0.12, mainStoryBeatActive: true }),
      );
      expect(resGuard).not.toBeNull();
      expect(resGuard!.faunaSummary!.wildCityAttackThisTick).toBe(false);
      expect(resGuard!.faunaSummary!.mythicalCityAttackThisTick).toBe(false);
    } finally {
      client.dispose();
    }
  });
});
