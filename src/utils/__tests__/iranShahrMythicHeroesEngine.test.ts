import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_MYTHIC_HERO_IDS,
  DEFAULT_FREE_MYTHIC_HERO_ID,
  IRANSHAHR_MONUMENT_FALLBACK_COORDS,
  MYTHIC_HEROES_STORAGE_KEY,
  MYTHIC_HERO_CATALOG,
  MYTHIC_HERO_LIST,
  MYTHIC_HERO_MAX_DEPLOYED,
  MYTHIC_HERO_MAX_LEVEL,
  applyMythicHeroesArmyPowerBonus,
  computeMythicHeroEffectiveStats,
  computeMythicHeroPerUnitPowerBonus,
  computeMythicHeroUpgradeCost,
  computeMythicHeroesSnapshot,
  computeMythicHeroesSnapshotInto,
  createEmptyMythicHeroesSnapshot,
  getDefaultMythicHeroesState,
  getMythicHeroesStorageKey,
  loadMythicHeroesState,
  sanitizeMythicHeroesState,
  saveMythicHeroesState,
  toggleDeployMythicHero,
  unlockMythicHero,
  upgradeMythicHero,
  type MythicHeroId,
  type MythicHeroesOperationalState,
} from '../iranShahrMythicHeroesEngine';
import { getInitialIranShahrSaveData, type IranShahrSaveData } from '../iranShahrSaveEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import { clearSaveLocalCaches } from '../../services/gameService';

class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

function makeRichSave(gold = 5000, energy = 2000): IranShahrSaveData {
  const base = getInitialIranShahrSaveData();
  return {
    ...base,
    gatheredPlunder: {
      ...base.gatheredPlunder,
      gold,
      energy,
      stone: 1000,
    },
  };
}

describe('iranShahrMythicHeroesEngine', () => {
  let mockStorage: MemoryStorage;

  beforeEach(() => {
    mockStorage = new MemoryStorage();
    vi.stubGlobal('window', {
      localStorage: mockStorage,
      dispatchEvent: vi.fn(),
      CustomEvent: class MockCustomEvent {
        type: string;
        constructor(type: string) {
          this.type = type;
        }
      },
    });
    vi.stubGlobal('CustomEvent', class MockCustomEvent {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defines all 6 canonical mythic heroes with valid metadata and portrait paths', () => {
    expect(ALL_MYTHIC_HERO_IDS).toEqual([
      'rostam',
      'cyrus',
      'simurgh',
      'kaveh',
      'arash',
      'khajeh_nasir',
    ]);
    expect(MYTHIC_HERO_LIST).toHaveLength(6);

    for (const hero of MYTHIC_HERO_LIST) {
      expect(hero.nameFa.length).toBeGreaterThan(2);
      expect(hero.skillNameFa.length).toBeGreaterThan(2);
      expect(hero.portraitAssetPath).toMatch(/^\/assets\/iran_shahr\/portraits\/[a-z_]+\.png$/);
      expect(hero.baseStats.attack).toBeGreaterThan(0);
      expect(hero.baseStats.defense).toBeGreaterThan(0);
      expect(hero.baseStats.wisdom).toBeGreaterThan(0);
      expect(hero.baseStats.hp).toBeGreaterThan(0);
    }

    expect(MYTHIC_HERO_CATALOG.rostam.freeStarter).toBe(true);
    expect(MYTHIC_HERO_CATALOG.rostam.rarity).toBe('mythic');
    expect(MYTHIC_HERO_CATALOG.cyrus.rarity).toBe('mythic');
    expect(MYTHIC_HERO_CATALOG.simurgh.rarity).toBe('legendary');
    expect(MYTHIC_HERO_CATALOG.kaveh.rarity).toBe('epic');
    expect(MYTHIC_HERO_CATALOG.arash.rarity).toBe('epic');
    expect(MYTHIC_HERO_CATALOG.khajeh_nasir.rarity).toBe('epic');
  });

  it('provides canonical fallback coordinates for all 20 Iran-Shahr monuments', () => {
    const keys = Object.keys(IRANSHAHR_MONUMENT_FALLBACK_COORDS);
    expect(keys).toHaveLength(20);
    for (const key of keys) {
      const [x, y, z] = IRANSHAHR_MONUMENT_FALLBACK_COORDS[key];
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
      expect(Number.isFinite(z)).toBe(true);
    }
  });

  it('starts with Rostam unlocked and deployed at level 1 as anti-soft-lock starter', () => {
    const def = getDefaultMythicHeroesState();
    expect(def.schemaVersion).toBe(2);
    expect(def.heroes[DEFAULT_FREE_MYTHIC_HERO_ID]).toEqual({ unlocked: true, level: 1 });
    expect(def.deployedHeroIds).toEqual([DEFAULT_FREE_MYTHIC_HERO_ID]);
    expect(def.heroes.cyrus.unlocked).toBe(false);
    expect(def.heroes.simurgh.unlocked).toBe(false);
  });

  it('unlocks a hero atomically, prevents double-charge, and rejects insufficient resources', () => {
    const lowSave = makeRichSave(10, 5);
    const initial = getDefaultMythicHeroesState();

    const failLow = unlockMythicHero(lowSave, initial, 'cyrus');
    expect(failLow.ok).toBe(false);
    expect(failLow.reason).toBe('insufficient_resources');
    expect(failLow.nextSave.gatheredPlunder.gold).toBe(10);
    expect(failLow.nextState.heroes.cyrus.unlocked).toBe(false);

    const richSave = makeRichSave(1000, 500);
    const okUnlock = unlockMythicHero(richSave, initial, 'cyrus');
    expect(okUnlock.ok).toBe(true);
    expect(okUnlock.nextState.heroes.cyrus).toEqual({ unlocked: true, level: 1 });
    expect(okUnlock.nextSave.gatheredPlunder.gold).toBe(1000 - MYTHIC_HERO_CATALOG.cyrus.unlockCost.gold);
    expect(okUnlock.nextSave.gatheredPlunder.energy).toBe(
      500 - MYTHIC_HERO_CATALOG.cyrus.unlockCost.energy,
    );
    expect(okUnlock.nextState.deployedHeroIds).toContain('cyrus');

    // Double unlock attempt must NOT deduct again
    const dupUnlock = unlockMythicHero(okUnlock.nextSave, okUnlock.nextState, 'cyrus');
    expect(dupUnlock.ok).toBe(false);
    expect(dupUnlock.reason).toBe('already_unlocked');
    expect(dupUnlock.nextSave.gatheredPlunder.gold).toBe(okUnlock.nextSave.gatheredPlunder.gold);
    expect(dupUnlock.nextSave.gatheredPlunder.energy).toBe(okUnlock.nextSave.gatheredPlunder.energy);

    // Invalid hero id is rejected safely
    const bad = unlockMythicHero(richSave, initial, 'unknown_hero' as MythicHeroId);
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBe('invalid_hero');
  });

  it('upgrades unlocked heroes with scaling stats and enforces max level cap', () => {
    let save = makeRichSave(10000, 10000);
    let state = getDefaultMythicHeroesState();

    // Locked hero cannot be upgraded
    const lockedAttempt = upgradeMythicHero(save, state, 'kaveh');
    expect(lockedAttempt.ok).toBe(false);
    expect(lockedAttempt.reason).toBe('not_unlocked');

    const lv1Stats = computeMythicHeroEffectiveStats('rostam', 1);
    const lv1Cost = computeMythicHeroUpgradeCost('rostam', 1);
    const up = upgradeMythicHero(save, state, 'rostam');
    expect(up.ok).toBe(true);
    expect(up.nextState.heroes.rostam.level).toBe(2);
    expect(up.nextSave.gatheredPlunder.gold).toBe(10000 - lv1Cost.gold);
    expect(up.nextSave.gatheredPlunder.energy).toBe(10000 - lv1Cost.energy);

    const lv2Stats = computeMythicHeroEffectiveStats('rostam', 2);
    expect(lv2Stats.attack).toBeGreaterThan(lv1Stats.attack);
    expect(lv2Stats.defense).toBeGreaterThan(lv1Stats.defense);
    expect(lv2Stats.wisdom).toBeGreaterThan(lv1Stats.wisdom);
    expect(lv2Stats.hp).toBeGreaterThan(lv1Stats.hp);

    save = up.nextSave;
    state = up.nextState;
    for (let lv = 2; lv < MYTHIC_HERO_MAX_LEVEL; lv += 1) {
      const step = upgradeMythicHero(save, state, 'rostam');
      expect(step.ok).toBe(true);
      save = step.nextSave;
      state = step.nextState;
    }
    expect(state.heroes.rostam.level).toBe(MYTHIC_HERO_MAX_LEVEL);

    const capped = upgradeMythicHero(save, state, 'rostam');
    expect(capped.ok).toBe(false);
    expect(capped.reason).toBe('max_level');
    expect(capped.nextSave.gatheredPlunder.gold).toBe(save.gatheredPlunder.gold);
  });

  it('enforces maximum 3 simultaneously deployed heroes and allows swapping', () => {
    let save = makeRichSave(5000, 5000);
    let state = getDefaultMythicHeroesState();

    // Unlock 3 additional heroes (total 4 unlocked)
    for (const id of ['cyrus', 'simurgh', 'kaveh'] as const) {
      const u = unlockMythicHero(save, state, id);
      expect(u.ok).toBe(true);
      save = u.nextSave;
      state = u.nextState;
    }
    expect(state.deployedHeroIds).toHaveLength(MYTHIC_HERO_MAX_DEPLOYED);
    expect(state.deployedHeroIds).toEqual(['rostam', 'cyrus', 'simurgh']);

    // Cannot deploy locked hero
    const lockedDeploy = toggleDeployMythicHero(state, 'arash');
    expect(lockedDeploy.ok).toBe(false);
    expect(lockedDeploy.reason).toBe('not_unlocked');

    // Cannot deploy 4th unlocked hero while full
    const fullDeploy = toggleDeployMythicHero(state, 'kaveh');
    expect(fullDeploy.ok).toBe(false);
    expect(fullDeploy.reason).toBe('squad_full');

    // Undeploy one and deploy kaveh
    const removed = toggleDeployMythicHero(state, 'cyrus');
    expect(removed.ok).toBe(true);
    expect(removed.action).toBe('undeployed');
    expect(removed.nextState.deployedHeroIds).toEqual(['rostam', 'simurgh']);

    const added = toggleDeployMythicHero(removed.nextState, 'kaveh');
    expect(added.ok).toBe(true);
    expect(added.action).toBe('deployed');
    expect(added.nextState.deployedHeroIds).toEqual(['rostam', 'simurgh', 'kaveh']);
  });

  it('computes snapshots in-place with Zero-Allocation and deduplicates duplicate IDs', () => {
    const state: MythicHeroesOperationalState = {
      schemaVersion: 2,
      heroes: {
        rostam: { unlocked: true, level: 3 },
        cyrus: { unlocked: true, level: 2 },
        simurgh: { unlocked: false, level: 1 },
        kaveh: { unlocked: false, level: 1 },
        arash: { unlocked: false, level: 1 },
        khajeh_nasir: { unlocked: false, level: 1 },
      },
      deployedHeroIds: ['rostam', 'rostam', 'cyrus', 'simurgh'] as MythicHeroId[],
      lastUpdatedAt: 1000,
    };

    const target = createEmptyMythicHeroesSnapshot();
    const returned = computeMythicHeroesSnapshotInto(state, target);
    expect(returned).toBe(target);

    const rostamStats = computeMythicHeroEffectiveStats('rostam', 3);
    const cyrusStats = computeMythicHeroEffectiveStats('cyrus', 2);
    expect(target.deployedCount).toBe(2);
    expect(target.unlockedCount).toBe(2);
    expect(target.totalAttackBonus).toBe(rostamStats.attack + cyrusStats.attack);
    expect(target.totalDefenseBonus).toBe(rostamStats.defense + cyrusStats.defense);
    expect(target.totalWisdomBonus).toBe(rostamStats.wisdom + cyrusStats.wisdom);
    expect(target.totalHpBonus).toBe(rostamStats.hp + cyrusStats.hp);
    expect(target.averageDeployedLevel).toBe(2.5);
    expect(target.combatPowerMultiplierPercent).toBeGreaterThan(0);
    expect(target.dungeonWisdomBonus).toBeGreaterThan(0);

    // Calling again on the same object mutates it cleanly without accumulating stale totals
    const emptyState: MythicHeroesOperationalState = {
      ...state,
      deployedHeroIds: [],
    };
    const returned2 = computeMythicHeroesSnapshotInto(emptyState, target);
    expect(returned2).toBe(target);
    expect(target.deployedCount).toBe(0);
    expect(target.totalAttackBonus).toBe(0);
    expect(target.totalTeamPower).toBe(0);
    expect(target.combatPowerMultiplierPercent).toBe(0);
  });

  it('sanitizes NaN, Infinity, negative numbers, and corrupted payloads safely', () => {
    const corrupted = sanitizeMythicHeroesState({
      heroes: {
        rostam: { unlocked: false, level: Number.NaN },
        cyrus: { unlocked: true, level: 999 },
        simurgh: { unlocked: true, level: -5 },
        kaveh: { unlocked: true, level: Number.POSITIVE_INFINITY },
      },
      deployedHeroIds: ['cyrus', 'invalid', 'cyrus', 'simurgh', 'kaveh', 'rostam'],
      lastUpdatedAt: Number.NaN,
    });

    // Rostam is freeStarter so always unlocked
    expect(corrupted.heroes.rostam).toEqual({ unlocked: true, level: 1 });
    expect(corrupted.heroes.cyrus).toEqual({ unlocked: true, level: MYTHIC_HERO_MAX_LEVEL });
    expect(corrupted.heroes.simurgh).toEqual({ unlocked: true, level: 1 });
    expect(corrupted.heroes.kaveh).toEqual({ unlocked: true, level: 1 });
    expect(corrupted.deployedHeroIds).toEqual(['cyrus', 'simurgh', 'kaveh']);
    expect(corrupted.lastUpdatedAt).toBe(0);

    const nullSanitized = sanitizeMythicHeroesState(null);
    expect(nullSanitized).toEqual(getDefaultMythicHeroesState());

    expect(applyMythicHeroesArmyPowerBonus(Number.NaN, corrupted)).toBe(0);
    expect(applyMythicHeroesArmyPowerBonus(-100, corrupted)).toBe(0);
    expect(applyMythicHeroesArmyPowerBonus(1000, corrupted)).toBeGreaterThan(1000);

    expect(computeMythicHeroPerUnitPowerBonus(corrupted, 0)).toBeGreaterThan(0);
    expect(computeMythicHeroPerUnitPowerBonus(corrupted, Number.NaN)).toBeGreaterThan(0);
    expect(computeMythicHeroPerUnitPowerBonus({ ...corrupted, deployedHeroIds: [] }, 3)).toBe(0);
    expect(computeMythicHeroesSnapshot(null).deployedCount).toBe(1);
  });

  it('isolates storage by saveId and integrates with iranShahrBundleEngine & clearSaveLocalCaches', () => {
    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(MYTHIC_HEROES_STORAGE_KEY);

    const save1State = getDefaultMythicHeroesState();
    const save10Unlock = unlockMythicHero(makeRichSave(5000, 5000), save1State, 'khajeh_nasir').nextState;
    const save1Unlock = unlockMythicHero(makeRichSave(5000, 5000), save1State, 'arash').nextState;

    saveMythicHeroesState(save1Unlock, 'save_1');
    saveMythicHeroesState(save10Unlock, 'save_10');

    expect(getMythicHeroesStorageKey('save_1')).not.toBe(getMythicHeroesStorageKey('save_10'));
    expect(loadMythicHeroesState('save_1').heroes.arash.unlocked).toBe(true);
    expect(loadMythicHeroesState('save_1').heroes.khajeh_nasir.unlocked).toBe(false);
    expect(loadMythicHeroesState('save_10').heroes.khajeh_nasir.unlocked).toBe(true);
    expect(loadMythicHeroesState('save_10').heroes.arash.unlocked).toBe(false);

    // Bundle round-trip
    const bundle = collectIranShahrGameSaveBundle('save_1');
    expect(bundle).toBeDefined();
    expect(bundle?.mythicHeroes?.heroes.arash.unlocked).toBe(true);

    const sanitized = sanitizeIranShahrGameSaveBundle(bundle);
    expect(sanitized).toBeDefined();
    expect(sanitized?.mythicHeroes?.heroes.arash.unlocked).toBe(true);

    // Clear ONLY save_1; save_10 must remain intact (no prefix bleed)
    clearSaveLocalCaches('save_1');
    expect(mockStorage.getItem(getMythicHeroesStorageKey('save_1'))).toBeNull();
    expect(loadMythicHeroesState('save_10').heroes.khajeh_nasir.unlocked).toBe(true);

    // Hydrate save_1 back from sanitized bundle
    hydrateIranShahrStorageFromGameSave('save_1', sanitized);
    expect(loadMythicHeroesState('save_1').heroes.arash.unlocked).toBe(true);
  });
});
