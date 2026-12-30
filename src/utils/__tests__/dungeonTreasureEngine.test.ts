import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  getDungeonChestRarityOdds,
  rollDungeonTreasureChest,
} from '../dungeonTreasureEngine';
import type { DungeonSpec } from '../../data/planetLore';

const SAMPLE_DUNGEON: DungeonSpec = {
  id: 'test_dungeon',
  name: 'آزمایشگاه کهن',
  description: 'سیاه‌چال آزمایشی',
  recommendedLevel: 3,
  floors: 4,
  baseEnemyPower: 120,
  theme: 'crystal',
  bossName: 'نگهبان آزمایشی',
  bossTitle: 'ارباب بلور',
  floorWaves: [],
  rewards: {
    gold: 200,
    diamonds: 15,
    heroItem: {
      id: 'item_test_relic',
      name: 'یادگار آزمایشی',
      icon: '🗡️',
      powerBonus: 18,
      description: 'آیتم تستی',
    },
  },
} as unknown as DungeonSpec;

describe('dungeonTreasureEngine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes normalized rarity odds summing to 100 across valid levels', () => {
    for (const lv of [1, 3, 5, 10]) {
      const odds = getDungeonChestRarityOdds(lv);
      expect(odds.common + odds.rare + odds.legendary).toBe(100);
      expect(odds.common).toBeGreaterThanOrEqual(1);
      expect(odds.rare).toBeGreaterThanOrEqual(1);
      expect(odds.legendary).toBeGreaterThanOrEqual(1);
    }
  });

  it('guards NaN, Infinity, and negative recommendedLevel safely', () => {
    expect(getDungeonChestRarityOdds(Number.NaN)).toEqual(getDungeonChestRarityOdds(1));
    expect(getDungeonChestRarityOdds(Number.POSITIVE_INFINITY)).toEqual(getDungeonChestRarityOdds(1));
    expect(getDungeonChestRarityOdds(-5)).toEqual(getDungeonChestRarityOdds(1));
    expect(getDungeonChestRarityOdds(999)).toEqual(getDungeonChestRarityOdds(10));
  });

  it('rolls valid legendary chest rewards deterministically when Math.random is stubbed', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const outcome = rollDungeonTreasureChest(SAMPLE_DUNGEON, false);
    expect(outcome.rarity).toBe('legendary');
    expect(outcome.gold).toBeGreaterThanOrEqual(80);
    expect(outcome.diamonds).toBeGreaterThanOrEqual(6);
    expect(outcome.items.length).toBe(2);
    expect(outcome.totalHeroPowerBonus).toBe(
      outcome.items.reduce((sum, item) => sum + item.powerBonus, 0),
    );
  });

  it('applies repeat factor and omits first-clear relic when dungeon is already cleared', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const outcome = rollDungeonTreasureChest(SAMPLE_DUNGEON, true);
    expect(outcome.rarity).toBe('common');
    expect(outcome.items.length).toBe(1);
    expect(outcome.items[0].id).not.toBe('item_test_relic');
  });
});
