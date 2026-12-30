import { describe, it, expect } from 'vitest';
import {
  createInitialSects,
  getTempleUpgradeCost,
  upgradeSectTemple,
  setStateDoctrine,
  calculateSectBonuses,
  advanceSectsTick,
  MAX_TEMPLE_LEVEL,
  type CultivationSectState,
} from '../cultivationSectsEngine';

describe('cultivationSectsEngine', () => {
  it('1. creates 4 canonical initial sects with balanced influence summing to 100%', () => {
    const sects = createInitialSects();
    expect(sects).toHaveLength(4);
    expect(sects.map((s) => s.focus)).toEqual(['martial', 'harmony', 'scholarly', 'mercantile']);
    expect(sects.every((s) => s.templeLevel === 0)).toBe(true);
    expect(sects.every((s) => s.isStateDoctrine === false)).toBe(true);
    const totalInfluence = sects.reduce((sum, s) => sum + s.influencePercent, 0);
    expect(totalInfluence).toBe(100);
  });

  it('2. scales temple upgrade costs by templeLevel and returns zero cost at max level 5', () => {
    const [first] = createInitialSects();
    const costLvl0 = getTempleUpgradeCost(first);
    const costLvl2 = getTempleUpgradeCost({ ...first, templeLevel: 2 });
    const costMax = getTempleUpgradeCost({ ...first, templeLevel: MAX_TEMPLE_LEVEL });

    expect(costLvl2.materials).toBeGreaterThan(costLvl0.materials);
    expect(costLvl2.energy).toBeGreaterThan(costLvl0.energy);
    expect(costLvl2.gold).toBeGreaterThan(costLvl0.gold);
    expect(costMax).toEqual({ materials: 0, energy: 0, gold: 0 });
  });

  it('3. upgrades a sect temple when resources are sufficient and normalizes influence to 100', () => {
    const sects = createInitialSects();
    const res = { materials: 200, energy: 200, gold: 200 };
    const result = upgradeSectTemple(sects, 'sect_martial_dao', res);

    expect(result.success).toBe(true);
    const upgraded = result.updatedSects.find((s) => s.id === 'sect_martial_dao')!;
    expect(upgraded.templeLevel).toBe(1);
    expect(upgraded.followers).toBeGreaterThan(25);
    expect(upgraded.influencePercent).toBeGreaterThan(25);
    expect(result.updatedResources).toEqual({
      materials: 160,
      energy: 175,
      gold: 165,
    });
    const sumInfluence = result.updatedSects.reduce((sum, s) => sum + s.influencePercent, 0);
    expect(sumInfluence).toBe(100);
  });

  it('4. rejects temple upgrade when resources are insufficient', () => {
    const sects = createInitialSects();
    const res = { materials: 10, energy: 10, gold: 10 };
    const result = upgradeSectTemple(sects, 'sect_martial_dao', res);

    expect(result.success).toBe(false);
    expect(result.costPaid).toEqual({ materials: 0, energy: 0, gold: 0 });
    expect(result.updatedSects.find((s) => s.id === 'sect_martial_dao')?.templeLevel).toBe(0);
  });

  it('5. rejects temple upgrade when sect is already at max level 5', () => {
    const sects = createInitialSects().map((s, idx) =>
      idx === 0 ? { ...s, templeLevel: MAX_TEMPLE_LEVEL } : s
    );
    const res = { materials: 1000, energy: 1000, gold: 1000 };
    const result = upgradeSectTemple(sects, sects[0].id, res);

    expect(result.success).toBe(false);
    expect(result.updatedSects[0].templeLevel).toBe(MAX_TEMPLE_LEVEL);
  });

  it('6. rejects setting state doctrine on a sect with templeLevel 0', () => {
    const sects = createInitialSects();
    const result = setStateDoctrine(sects, 'sect_cosmic_wisdom');

    expect(result.success).toBe(false);
    expect(result.updatedSects.every((s) => !s.isStateDoctrine)).toBe(true);
  });

  it('7. sets state doctrine on a sect with templeLevel >= 1 and ensures only one sect is active', () => {
    const sects = createInitialSects().map((s) => ({ ...s, templeLevel: 1 }));
    const res1 = setStateDoctrine(sects, 'sect_martial_dao');
    expect(res1.success).toBe(true);
    expect(res1.updatedSects.find((s) => s.id === 'sect_martial_dao')?.isStateDoctrine).toBe(true);

    const res2 = setStateDoctrine(res1.updatedSects, 'sect_golden_commerce');
    expect(res2.success).toBe(true);
    expect(res2.updatedSects.filter((s) => s.isStateDoctrine)).toHaveLength(1);
    expect(res2.updatedSects.find((s) => s.id === 'sect_golden_commerce')?.isStateDoctrine).toBe(true);
  });

  it('8. calculates aggregate empire bonuses and applies 1.5x multiplier for state doctrine', () => {
    const baseSects = createInitialSects().map((s) =>
      s.id === 'sect_martial_dao' ? { ...s, templeLevel: 2, isStateDoctrine: false } : s
    );
    const baseBonuses = calculateSectBonuses(baseSects);
    expect(baseBonuses.combatPowerBonusPercent).toBe(10);

    const doctrineSects = baseSects.map((s) =>
      s.id === 'sect_martial_dao' ? { ...s, isStateDoctrine: true } : s
    );
    const doctrineBonuses = calculateSectBonuses(doctrineSects);
    expect(doctrineBonuses.combatPowerBonusPercent).toBe(15);
  });

  it('9. advances yearly sect tick, grows followers for active temples, and normalizes influence to 100', () => {
    const sects = createInitialSects().map((s) =>
      s.id === 'sect_cosmic_wisdom' ? { ...s, templeLevel: 3, isStateDoctrine: true } : s
    );
    const beforeFollowers = sects.find((s) => s.id === 'sect_cosmic_wisdom')!.followers;
    const { updatedSects, bonuses } = advanceSectsTick(sects);

    const afterSect = updatedSects.find((s) => s.id === 'sect_cosmic_wisdom')!;
    expect(afterSect.followers).toBeGreaterThan(beforeFollowers);
    expect(updatedSects.reduce((sum, s) => sum + s.influencePercent, 0)).toBe(100);
    expect(bonuses.researchBonusPercent).toBeGreaterThan(0);
  });

  it('10. guards against NaN, Infinity, and negative inputs across all functions', () => {
    const corrupted: CultivationSectState[] = createInitialSects().map((s) => ({
      ...s,
      templeLevel: -5,
      followers: Number.NaN,
      influencePercent: Number.POSITIVE_INFINITY,
    }));

    const { updatedSects, bonuses } = advanceSectsTick(corrupted);
    expect(updatedSects.every((s) => Number.isFinite(s.followers) && s.followers >= 0)).toBe(true);
    expect(updatedSects.reduce((sum, s) => sum + s.influencePercent, 0)).toBe(100);
    expect(Number.isFinite(bonuses.ideologicalTension)).toBe(true);
    expect(bonuses.ideologicalTension).toBeGreaterThanOrEqual(0);
    expect(bonuses.ideologicalTension).toBeLessThanOrEqual(100);
  });
});
