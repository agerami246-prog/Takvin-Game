import { describe, expect, it } from 'vitest';
import type { Hero } from '../../types/game';
import {
  adjustFormationRowCount,
  autoFillDungeonSquadFormation,
  BARRACKS_SOLDIER_ENERGY_COST,
  BARRACKS_SOLDIER_GOLD_COST,
  buildDungeonDeploymentFromPrep,
  clearDungeonSquadPrepState,
  computeBarracksTrainQuote,
  computeFormationCombatModifiers,
  distributeSoldiersAcrossRows,
  DUNGEON_HERO_REST_DURATION_MS,
  evaluateDungeonSquadReadiness,
  executeAtomicBarracksTraining,
  getDungeonSquadPrepStorageKey,
  loadDungeonSquadPrepState,
  resolveDungeonCasualties,
  saveDungeonSquadPrepState,
} from '../dungeonSquadPrepEngine';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function makeHero(overrides: Partial<Hero> & { id: string; name: string }): Hero {
  return {
    title: 'نگهبان',
    race: 'انسان',
    heroClass: 'warrior',
    level: 2,
    maxLevel: 10,
    xp: 0,
    power: 60,
    age: 24,
    ability: 'ضربه شمشیر',
    rarity: 'common',
    seedId: 'magic',
    knowledgeLevelAtCreation: 1,
    trainingSkillRanks: {},
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('dungeonSquadPrepEngine', () => {
  describe('3-row formation modifiers and live readiness vs dungeon power', () => {
    it('protects backline and grants ranged bonus while frontline is alive, and exposes backline when frontline falls', () => {
      const shielded = computeFormationCombatModifiers({
        formationCounts: { frontline: 3, midline: 2, backline: 2 },
        aliveFrontlineCount: 2,
      });
      expect(shielded.hasActiveFrontline).toBe(true);
      expect(shielded.frontlineDamageTakenMult).toBeLessThan(1);
      expect(shielded.backlineDamageTakenMult).toBeLessThan(shielded.frontlineDamageTakenMult);
      expect(shielded.backlineRangedBonusMult).toBeGreaterThan(1.1);

      const exposed = computeFormationCombatModifiers({
        formationCounts: { frontline: 3, midline: 2, backline: 2 },
        aliveFrontlineCount: 0,
      });
      expect(exposed.hasActiveFrontline).toBe(false);
      expect(exposed.backlineDamageTakenMult).toBeGreaterThan(1);
      expect(exposed.backlineRangedBonusMult).toBeLessThan(shielded.backlineRangedBonusMult);
    });

    it('classifies squad risk accurately as کم‌خطر / متعادل / پرخطر aligned with computePowerDeficitMultiplier', () => {
      const strongHero = makeHero({ id: 'h1', name: 'آرش', power: 180, heroClass: 'warrior' });
      const weakHero = makeHero({ id: 'h2', name: 'سهراب', power: 25, heroClass: 'mage' });

      const lowRisk = evaluateDungeonSquadReadiness({
        dungeonRecommendedLevel: 1,
        dungeonEnemyPower: 150,
        heroes: [strongHero],
        selectedHeroIds: ['h1'],
        heroFormationRows: { h1: 'frontline' },
        formationCounts: { frontline: 3, midline: 2, backline: 2 },
        availableSoldiers: 7,
        currentBattleEnergy: 10,
        currentStoredEnergy: 500,
      });
      expect(lowRisk.riskLevel).toBe('low');
      expect(lowRisk.riskLabelFa).toBe('کم‌خطر');
      expect(lowRisk.powerDeficitMultiplier).toBe(1);
      expect(lowRisk.formationSynergyPower).toBeGreaterThan(0);
      expect(lowRisk.battleEnergyLabelFa).toBe('انرژی نبرد');
      expect(lowRisk.storedEnergyLabelFa).toBe('انرژی ذخیره');
      expect(lowRisk.canAffordDispatch).toBe(true);

      const balanced = evaluateDungeonSquadReadiness({
        dungeonRecommendedLevel: 2,
        dungeonEnemyPower: 200,
        heroes: [makeHero({ id: 'h3', name: 'کاوه', power: 110 })],
        selectedHeroIds: ['h3'],
        heroFormationRows: { h3: 'frontline' },
        formationCounts: { frontline: 2, midline: 2, backline: 1 },
        availableSoldiers: 5,
        currentBattleEnergy: 5,
        currentStoredEnergy: 200,
      });
      expect(balanced.riskLevel).toBe('balanced');
      expect(balanced.riskLabelFa).toBe('متعادل');

      const highRisk = evaluateDungeonSquadReadiness({
        dungeonRecommendedLevel: 5,
        dungeonEnemyPower: 400,
        heroes: [weakHero],
        selectedHeroIds: ['h2'],
        heroFormationRows: { h2: 'backline' },
        formationCounts: { frontline: 0, midline: 0, backline: 0 },
        availableSoldiers: 0,
        currentBattleEnergy: 5,
        currentStoredEnergy: 0,
      });
      expect(highRisk.riskLevel).toBe('high');
      expect(highRisk.riskLabelFa).toBe('پرخطر');
      expect(highRisk.powerDeficitMultiplier).toBeGreaterThan(1);
      expect(highRisk.isSoloHeroFallback).toBe(true);
      // Anti-soft-lock: 0 soldiers costs 0 stored energy so player can still enter with hero
      expect(highRisk.storedEnergyCost).toBe(0);
      expect(highRisk.canAffordDispatch).toBe(true);
      expect(highRisk.warningsFa.length).toBeGreaterThan(0);
    });

    it('builds backward-compatible DungeonDeploymentConfig from readiness result', () => {
      const hero = makeHero({ id: 'h1', name: 'رستم', power: 90 });
      const readiness = evaluateDungeonSquadReadiness({
        dungeonRecommendedLevel: 2,
        heroes: [hero],
        selectedHeroIds: ['h1'],
        heroFormationRows: { h1: 'frontline' },
        formationCounts: { frontline: 2, midline: 1, backline: 1 },
        availableSoldiers: 4,
        currentBattleEnergy: 10,
        currentStoredEnergy: 200,
      });
      const deployment = buildDungeonDeploymentFromPrep(readiness, 1);
      expect(deployment.mode).toBe('hero_army');
      expect(deployment.heroIds).toEqual(['h1']);
      expect(deployment.armySoldiersSent).toBe(4);
      expect(deployment.formationCounts).toEqual({ frontline: 2, midline: 1, backline: 1 });
      expect(deployment.heroFormationRows).toEqual({ h1: 'frontline' });
      expect(deployment.dispatchBattleEnergyCost).toBe(1);
      expect(deployment.dispatchStoredEnergyCost).toBe(8);
    });
  });

  describe('real post-dungeon casualties and anti-soft-lock hero rest', () => {
    it('deducts fallen soldiers from village first then native armies and never goes negative', () => {
      const nowMs = 1_700_000_000_000;
      const res = resolveDungeonCasualties({
        villageSoldiers: 4,
        nativeRaceSoldiers: { elf_city: 5, dwarf_city: 3 },
        soldiersDeployed: 10,
        soldiersLostInRun: 7,
        deployedHeroIds: ['h1', 'h2'],
        fallenHeroIds: ['h2'],
        nowMs,
      });

      expect(res.soldiersLostApplied).toBe(7);
      expect(res.villageSoldiersLost).toBe(4);
      expect(res.nextVillageSoldiers).toBe(0);
      expect(res.nativeSoldiersLost).toBe(3);
      expect(res.nextNativeRaceSoldiers.dwarf_city).toBeUndefined();
      expect(res.nextNativeRaceSoldiers.elf_city).toBe(5);
      expect(res.remainingTotalSoldiers).toBe(5);
      // Fallen hero is marked resting temporarily, never deleted
      expect(res.fallenHeroIds).toEqual(['h2']);
      expect(res.nextRestingHeroesUntilMs.h2).toBe(nowMs + DUNGEON_HERO_REST_DURATION_MS);
      expect(res.summaryFa).toContain('۷');
      expect(res.summaryFa).toContain('۵');
    });

    it('clamps extreme/NaN casualty inputs so soldier counts never become negative or NaN', () => {
      const res = resolveDungeonCasualties({
        villageSoldiers: 3,
        nativeRaceSoldiers: { elf_city: Number.NaN, orc_city: -5 },
        soldiersDeployed: 999,
        soldiersLostInRun: 999,
        deployedHeroIds: ['h1'],
        fallenHeroIds: ['h1', 'unknown_hero'],
        nowMs: 1000,
      });
      expect(res.nextVillageSoldiers).toBe(0);
      expect(res.remainingTotalSoldiers).toBe(0);
      expect(Number.isFinite(res.soldiersLostApplied)).toBe(true);
      expect(res.fallenHeroIds).toEqual(['h1']);
    });

    it('allows solo hero autofill even if all heroes are resting (anti-soft-lock)', () => {
      const h1 = makeHero({ id: 'h1', name: 'آرتین', power: 85 });
      const h2 = makeHero({ id: 'h2', name: 'سارا', power: 50, heroClass: 'mage' });
      const auto = autoFillDungeonSquadFormation({
        heroes: [h1, h2],
        availableSoldiers: 0,
        restingHeroIds: ['h1', 'h2'],
      });
      expect(auto.selectedHeroIds.length).toBeGreaterThan(0);
      expect(auto.formationCounts).toEqual({ frontline: 0, midline: 0, backline: 0 });
    });
  });

  describe('atomic barracks training with NaN and double-tap guards', () => {
    it('computes exact +1 / +5 / fill costs and deducts atomically on success', () => {
      const q1 = computeBarracksTrainQuote({
        requestedCount: 1,
        currentSoldiers: 10,
        availableEnergy: 550,
        availableGold: 150,
      });
      expect(BARRACKS_SOLDIER_ENERGY_COST).toBe(10);
      expect(BARRACKS_SOLDIER_GOLD_COST).toBe(20);
      expect(q1.ok).toBe(true);
      expect(q1.countToTrain).toBe(1);
      expect(q1.totalEnergyCost).toBe(10);
      expect(q1.totalGoldCost).toBe(20);
      expect(q1.nextSoldiers).toBe(11);
      expect(q1.remainingEnergy).toBe(540);
      expect(q1.remainingGold).toBe(130);

      const q5 = computeBarracksTrainQuote({
        requestedCount: 5,
        currentSoldiers: 10,
        availableEnergy: 550,
        availableGold: 150,
      });
      expect(q5.ok).toBe(true);
      expect(q5.countToTrain).toBe(5);
      expect(q5.totalEnergyCost).toBe(50);
      expect(q5.totalGoldCost).toBe(100);
      expect(q5.nextSoldiers).toBe(15);

      const qFill = computeBarracksTrainQuote({
        requestedCount: 'fill',
        currentSoldiers: 47,
        maxSoldiers: 50,
        availableEnergy: 1000,
        availableGold: 1000,
      });
      expect(qFill.ok).toBe(true);
      expect(qFill.countToTrain).toBe(3);
      expect(qFill.nextSoldiers).toBe(50);
    });

    it('rejects insufficient resources and NaN/Infinity without partial deduction', () => {
      const lowGold = computeBarracksTrainQuote({
        requestedCount: 5,
        currentSoldiers: 5,
        availableEnergy: 1000,
        availableGold: 40,
      });
      expect(lowGold.ok).toBe(false);
      expect(lowGold.countToTrain).toBe(0);
      expect(lowGold.remainingGold).toBe(40);
      expect(lowGold.remainingEnergy).toBe(1000);

      const nanCase = computeBarracksTrainQuote({
        requestedCount: 1,
        currentSoldiers: 5,
        availableEnergy: Number.NaN,
        availableGold: Number.POSITIVE_INFINITY,
      });
      expect(nanCase.ok).toBe(false);
      expect(nanCase.countToTrain).toBe(0);
      expect(Number.isFinite(nanCase.nextSoldiers)).toBe(true);
    });

    it('blocks rapid double-tap execution within cooldown window', () => {
      const first = executeAtomicBarracksTraining({
        requestedCount: 1,
        currentSoldiers: 2,
        availableEnergy: 400,
        availableGold: 200,
        lastActionTimestampMs: 0,
        nowMs: 1000,
      });
      expect(first.ok).toBe(true);
      expect(first.blockedByDoubleTap).toBe(false);
      expect(first.nextActionTimestampMs).toBe(1000);

      const rapidSecond = executeAtomicBarracksTraining({
        requestedCount: 1,
        currentSoldiers: first.nextSoldiers,
        availableEnergy: first.remainingEnergy,
        availableGold: first.remainingGold,
        lastActionTimestampMs: first.nextActionTimestampMs,
        nowMs: 1120,
      });
      expect(rapidSecond.ok).toBe(false);
      expect(rapidSecond.blockedByDoubleTap).toBe(true);
      expect(rapidSecond.countToTrain).toBe(0);
      expect(rapidSecond.remainingEnergy).toBe(first.remainingEnergy);
    });
  });

  describe('autoFill distribution and saveId-isolated persistence', () => {
    it('distributes soldiers accurately across 3 rows and enforces upper/lower bounds on adjustment', () => {
      expect(distributeSoldiersAcrossRows(0)).toEqual({ frontline: 0, midline: 0, backline: 0 });
      expect(distributeSoldiersAcrossRows(1)).toEqual({ frontline: 1, midline: 0, backline: 0 });
      const ten = distributeSoldiersAcrossRows(10);
      expect(ten.frontline + ten.midline + ten.backline).toBe(10);
      expect(ten.frontline).toBeGreaterThanOrEqual(ten.backline);

      const capped = adjustFormationRowCount({ frontline: 2, midline: 1, backline: 1 }, 'frontline', 5, 4);
      expect(capped).toEqual({ frontline: 2, midline: 1, backline: 1 });
      const lowered = adjustFormationRowCount(capped, 'midline', -5, 4);
      expect(lowered.midline).toBe(0);
    });

    it('isolates persisted formations by saveId and clears cleanly without touching other saves', () => {
      const storage = createMemoryStorage();
      const saveA = 'slot_alpha';
      const saveB = 'slot_beta';

      saveDungeonSquadPrepState(
        saveA,
        {
          selectedHeroIds: ['h1'],
          heroFormationRows: { h1: 'frontline' },
          formationCounts: { frontline: 3, midline: 1, backline: 1 },
          restingHeroesUntilMs: { h2: 999999 },
          updatedAtMs: 12345,
        },
        storage,
      );
      saveDungeonSquadPrepState(
        saveB,
        {
          selectedHeroIds: ['h9'],
          heroFormationRows: { h9: 'backline' },
          formationCounts: { frontline: 0, midline: 0, backline: 2 },
          restingHeroesUntilMs: {},
          updatedAtMs: 54321,
        },
        storage,
      );

      expect(getDungeonSquadPrepStorageKey(saveA)).not.toBe(getDungeonSquadPrepStorageKey(saveB));
      expect(loadDungeonSquadPrepState(saveA, storage)?.selectedHeroIds).toEqual(['h1']);
      expect(loadDungeonSquadPrepState(saveB, storage)?.selectedHeroIds).toEqual(['h9']);

      clearDungeonSquadPrepState(saveA, storage);
      expect(loadDungeonSquadPrepState(saveA, storage)).toBeNull();
      expect(loadDungeonSquadPrepState(saveB, storage)?.selectedHeroIds).toEqual(['h9']);
    });
  });
});
