import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  WORKSHOP_MAX_LEVEL,
  WORKSHOP_MIN_LEVEL,
  computeBuiltWorkplacesCycleBonuses,
  getProfessionWorkplaceCycleYieldAtLevel,
  getProfessionWorkplaceLevelMultiplier,
  getProfessionWorkplaceLevelsStorageKey,
  getProfessionWorkplaceUpgradeCost,
  loadProfessionWorkplaceLevels,
  sanitizeWorkshopLevel,
  saveProfessionWorkplaceLevels,
  upgradeProfessionWorkplaceAtomic,
  clearProfessionWorkplaceLevelsStorage,
} from '../mainHouseProgressionEngine';
import {
  WORKPLACE_INTERIOR_THEMES,
  getWorkplaceInteriorTheme,
} from '../workplaceInteriorThemes';

const ALL_11_WORKPLACES = [
  'bakery',
  'blacksmith',
  'market',
  'fishing_dock',
  'mine_shaft',
  'school',
  'craftsman_workshop',
  'university',
  'hunter_guild',
  'healing_house',
  'arts_pavilion',
] as const;

describe('Workshop Lv.1 -> Lv.5 upgrades, saveId isolation & unique interior themes', () => {
  const originalLocalStorage = globalThis.localStorage;
  const originalWindow = (globalThis as { window?: unknown }).window;
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      get length() {
        return store.size;
      },
    };
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: mockStorage,
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: mockStorage },
    });
  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originalLocalStorage,
      });
    }
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
    }
  });

  it('sanitizes invalid and non-finite workshop levels safely into [1..5]', () => {
    expect(sanitizeWorkshopLevel(undefined)).toBe(WORKSHOP_MIN_LEVEL);
    expect(sanitizeWorkshopLevel(null)).toBe(WORKSHOP_MIN_LEVEL);
    expect(sanitizeWorkshopLevel(Number.NaN)).toBe(WORKSHOP_MIN_LEVEL);
    expect(sanitizeWorkshopLevel(Number.POSITIVE_INFINITY)).toBe(WORKSHOP_MIN_LEVEL);
    expect(sanitizeWorkshopLevel(-5)).toBe(WORKSHOP_MIN_LEVEL);
    expect(sanitizeWorkshopLevel(0)).toBe(WORKSHOP_MIN_LEVEL);
    expect(sanitizeWorkshopLevel(3.8)).toBe(3);
    expect(sanitizeWorkshopLevel(99)).toBe(WORKSHOP_MAX_LEVEL);
  });

  it('upgrades a built workplace sequentially from Lv.1 to Lv.5 and rejects beyond Lv.5', () => {
    let levels: Record<string, number> = {};
    let gold = 50_000;
    let energy = 20_000;
    let previousGoldYield = getProfessionWorkplaceCycleYieldAtLevel('bakery', 1).goldPerCycle;
    let previousEnergyYield = getProfessionWorkplaceCycleYieldAtLevel('bakery', 1).energyRate;

    for (let expectedLevel = 2; expectedLevel <= WORKSHOP_MAX_LEVEL; expectedLevel += 1) {
      const cost = getProfessionWorkplaceUpgradeCost('bakery', expectedLevel - 1);
      expect(cost.isMaxLevel).toBe(false);
      expect(cost.gold).toBeGreaterThan(0);

      const res = upgradeProfessionWorkplaceAtomic({
        buildingKey: 'bakery',
        builtKeys: ['bakery'],
        levels,
        gold,
        energy,
      });

      expect(res.ok).toBe(true);
      expect(res.previousLevel).toBe(expectedLevel - 1);
      expect(res.nextLevel).toBe(expectedLevel);
      expect(res.nextGold).toBe(gold - cost.gold);
      expect(res.nextEnergy).toBe(energy - cost.energy);

      const nextYield = getProfessionWorkplaceCycleYieldAtLevel('bakery', expectedLevel);
      expect(nextYield.goldPerCycle).toBeGreaterThanOrEqual(previousGoldYield);
      expect(nextYield.energyRate).toBeGreaterThanOrEqual(previousEnergyYield);
      expect(
        res.yieldDelta.goldPerCycle +
          res.yieldDelta.energyRate +
          res.yieldDelta.powerRate +
          res.yieldDelta.wisdomRate +
          res.yieldDelta.populationRate +
          res.yieldDelta.waterCoveragePerCycle,
      ).toBeGreaterThan(0);

      levels = res.nextLevels;
      gold = res.nextGold;
      energy = res.nextEnergy;
      previousGoldYield = nextYield.goldPerCycle;
      previousEnergyYield = nextYield.energyRate;
    }

    // Attempting Lv.5 -> Lv.6 must fail gracefully without mutating resources
    const capRes = upgradeProfessionWorkplaceAtomic({
      buildingKey: 'bakery',
      builtKeys: ['bakery'],
      levels,
      gold,
      energy,
    });
    expect(capRes.ok).toBe(false);
    expect(capRes.nextLevel).toBe(WORKSHOP_MAX_LEVEL);
    expect(capRes.deductedGold).toBe(0);
    expect(capRes.nextGold).toBe(gold);
  });

  it('rejects upgrade if workplace is not built, invalid, or player lacks gold/energy', () => {
    const unbuilt = upgradeProfessionWorkplaceAtomic({
      buildingKey: 'blacksmith',
      builtKeys: ['bakery'],
      levels: {},
      gold: 99999,
      energy: 99999,
    });
    expect(unbuilt.ok).toBe(false);

    const invalid = upgradeProfessionWorkplaceAtomic({
      buildingKey: 'unknown_shop',
      builtKeys: ['bakery'],
      levels: {},
      gold: 99999,
      energy: 99999,
    });
    expect(invalid.ok).toBe(false);

    const poor = upgradeProfessionWorkplaceAtomic({
      buildingKey: 'bakery',
      builtKeys: ['bakery'],
      levels: { bakery: 1 },
      gold: 0,
      energy: 0,
    });
    expect(poor.ok).toBe(false);
    expect(poor.deductedGold).toBe(0);
    expect(poor.deductedEnergy).toBe(0);

    const nonFinite = upgradeProfessionWorkplaceAtomic({
      buildingKey: 'bakery',
      builtKeys: ['bakery'],
      levels: { bakery: Number.NaN },
      gold: Number.NaN,
      energy: Number.NEGATIVE_INFINITY,
    });
    expect(nonFinite.ok).toBe(false);
    expect(Number.isFinite(nonFinite.nextGold)).toBe(true);
    expect(Number.isFinite(nonFinite.nextEnergy)).toBe(true);
  });

  it('persists workplace levels isolated by saveId and planetId', () => {
    const keyA = getProfessionWorkplaceLevelsStorageKey('save_alpha', 'home_planet');
    const keyB = getProfessionWorkplaceLevelsStorageKey('save_beta', 'home_planet');
    expect(keyA).not.toBe(keyB);

    saveProfessionWorkplaceLevels('save_alpha', 'home_planet', {
      bakery: 4,
      blacksmith: 3,
    });
    saveProfessionWorkplaceLevels('save_beta', 'home_planet', {
      bakery: 2,
    });

    expect(loadProfessionWorkplaceLevels('save_alpha', 'home_planet')).toEqual({
      bakery: 4,
      blacksmith: 3,
    });
    expect(loadProfessionWorkplaceLevels('save_beta', 'home_planet')).toEqual({
      bakery: 2,
    });
    expect(loadProfessionWorkplaceLevels('save_alpha', 'other_planet')).toEqual({});

    clearProfessionWorkplaceLevelsStorage('save_alpha');
    expect(loadProfessionWorkplaceLevels('save_alpha', 'home_planet')).toEqual({});
    expect(loadProfessionWorkplaceLevels('save_beta', 'home_planet')).toEqual({
      bakery: 2,
    });
  });

  it('scales cycle bonuses with workplace levels while preserving Lv.1 backward compatibility', () => {
    const keys = ['bakery', 'market', 'blacksmith'];
    const base = computeBuiltWorkplacesCycleBonuses(keys);
    const explicitLv1 = computeBuiltWorkplacesCycleBonuses(keys, {
      bakery: 1,
      market: 1,
      blacksmith: 1,
    });
    const upgraded = computeBuiltWorkplacesCycleBonuses(keys, {
      bakery: 5,
      market: 4,
      blacksmith: 3,
    });

    expect(explicitLv1).toEqual(base);
    expect(getProfessionWorkplaceLevelMultiplier(5)).toBeGreaterThan(
      getProfessionWorkplaceLevelMultiplier(1),
    );
    expect(
      upgraded.goldPerCycle + upgraded.energyRate + upgraded.powerRate + upgraded.wisdomRate,
    ).toBeGreaterThan(base.goldPerCycle + base.energyRate + base.powerRate + base.wisdomRate);
  });

  it('provides distinct interior themes, tools, worker roles and titles for all 11 workplaces', () => {
    const titles = new Set<string>();
    const roles = new Set<string>();
    const products = new Set<string>();
    const benchTools = new Set<string>();

    for (const key of ALL_11_WORKPLACES) {
      const theme = getWorkplaceInteriorTheme(key);
      expect(theme).not.toBeNull();
      expect(WORKPLACE_INTERIOR_THEMES[key]).toBeDefined();
      expect(theme!.titleFa.length).toBeGreaterThan(2);
      expect(theme!.workerRoleFa.length).toBeGreaterThan(2);
      expect(theme!.productLabelFa.length).toBeGreaterThan(2);
      expect(theme!.stationsFa.primary_hearth.length).toBeGreaterThan(2);
      expect(theme!.toolsByStationFa.craft_bench.length).toBeGreaterThan(2);

      titles.add(theme!.titleFa);
      roles.add(theme!.workerRoleFa);
      products.add(theme!.productLabelFa);
      benchTools.add(theme!.toolsByStationFa.craft_bench);
    }

    expect(titles.size).toBe(11);
    expect(roles.size).toBe(11);
    expect(products.size).toBe(11);
    expect(benchTools.size).toBe(11);
  });
});
