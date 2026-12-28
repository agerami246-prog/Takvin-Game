import { describe, expect, it } from 'vitest';
import {
  advanceMegastructureStage,
  calculateMegastructureBonuses,
  createInitialMegastructures,
  getMegastructureStageCost,
  toggleMegastructureActive,
  type MegastructureState,
} from '../megastructureEngine';

describe('megastructureEngine', () => {
  it('1. initializes all 4 canonical megastructures at stage 0 and inactive', () => {
    const list = createInitialMegastructures();
    expect(list).toHaveLength(4);
    expect(list.map((s) => s.type)).toEqual([
      'dyson_sphere',
      'wormhole_gate',
      'space_elevator',
      'orbital_energy_ring',
    ]);
    for (const item of list) {
      expect(item.stage).toBe(0);
      expect(item.maxStage).toBe(4);
      expect(item.active).toBe(false);
      expect(item.nameFa.length).toBeGreaterThan(2);
    }
  });

  it('2. scales stage construction cost linearly with target stage', () => {
    const dyson = createInitialMegastructures()[0];
    const stage1Cost = getMegastructureStageCost(dyson);
    const stage2Cost = getMegastructureStageCost({ ...dyson, stage: 1 });
    const stage4Cost = getMegastructureStageCost({ ...dyson, stage: 3 });

    expect(stage1Cost.materials).toBeGreaterThan(0);
    expect(stage2Cost.materials).toBe(stage1Cost.materials * 2);
    expect(stage4Cost.energy).toBe(stage1Cost.energy * 4);
  });

  it('3. returns zero cost when megastructure is already at max stage (4)', () => {
    const completed: MegastructureState = {
      ...createInitialMegastructures()[1],
      stage: 4,
      active: true,
    };
    const cost = getMegastructureStageCost(completed);
    expect(cost).toEqual({ materials: 0, energy: 0, gold: 0 });
  });

  it('4. advances stage, deducts cost, and activates structure when affordable', () => {
    const elevator = createInitialMegastructures()[2];
    const cost = getMegastructureStageCost(elevator);
    const resources = {
      materials: cost.materials + 100,
      energy: cost.energy + 50,
      gold: cost.gold + 25,
    };

    const res = advanceMegastructureStage(elevator, resources);
    expect(res.success).toBe(true);
    expect(res.updatedStructure.stage).toBe(1);
    expect(res.updatedStructure.active).toBe(true);
    expect(res.updatedResources).toEqual({
      materials: 100,
      energy: 50,
      gold: 25,
    });
    expect(res.costPaid).toEqual(cost);
  });

  it('5. rejects stage advance when resources are insufficient', () => {
    const dyson = createInitialMegastructures()[0];
    const res = advanceMegastructureStage(dyson, {
      materials: 50,
      energy: 50,
      gold: 50,
    });

    expect(res.success).toBe(false);
    expect(res.updatedStructure.stage).toBe(0);
    expect(res.updatedStructure.active).toBe(false);
    expect(res.updatedResources).toEqual({ materials: 50, energy: 50, gold: 50 });
  });

  it('6. rejects stage advance when structure is already at maxStage 4', () => {
    const maxed: MegastructureState = {
      ...createInitialMegastructures()[0],
      stage: 4,
      active: true,
    };
    const res = advanceMegastructureStage(maxed, {
      materials: 5000,
      energy: 5000,
      gold: 5000,
    });

    expect(res.success).toBe(false);
    expect(res.updatedStructure.stage).toBe(4);
    expect(res.costPaid).toEqual({ materials: 0, energy: 0, gold: 0 });
  });

  it('7. prevents toggling active state at stage 0, but toggles when stage >= 1', () => {
    const initial = createInitialMegastructures()[3];
    const stillInactive = toggleMegastructureActive(initial);
    expect(stillInactive.active).toBe(false);

    const stage2: MegastructureState = { ...initial, stage: 2, active: true };
    const paused = toggleMegastructureActive(stage2);
    expect(paused.active).toBe(false);

    const resumed = toggleMegastructureActive(paused);
    expect(resumed.active).toBe(true);
  });

  it('8. calculates baseline bonuses when all megastructures are inactive or stage 0', () => {
    const initial = createInitialMegastructures();
    const bonuses = calculateMegastructureBonuses(initial);
    expect(bonuses).toEqual({
      energyPerTick: 0,
      materialsPerTick: 0,
      goldPerTick: 0,
      fleetSpeedMultiplier: 1.0,
      originEnergyCapBonus: 0,
    });
  });

  it('9. aggregates resource yields, wormhole fleet speed multiplier, and energy cap bonus for active structures', () => {
    const structures = createInitialMegastructures().map((s) => ({
      ...s,
      stage: 2 as const,
      active: true,
    }));

    const bonuses = calculateMegastructureBonuses(structures);
    expect(bonuses.energyPerTick).toBeGreaterThan(100);
    expect(bonuses.materialsPerTick).toBeGreaterThan(50);
    expect(bonuses.goldPerTick).toBeGreaterThan(50);
    expect(bonuses.fleetSpeedMultiplier).toBe(1.5);
    expect(bonuses.originEnergyCapBonus).toBe(700);
  });

  it('10. guards against NaN, Infinity, and negative inputs deterministically', () => {
    const structure = {
      ...createInitialMegastructures()[0],
      stage: -5 as unknown as 0,
    };
    const res = advanceMegastructureStage(structure, {
      materials: Number.NaN,
      energy: -200,
      gold: Number.POSITIVE_INFINITY,
    });

    expect(res.success).toBe(false);
    expect(res.updatedStructure.stage).toBe(0);
    expect(res.updatedResources).toEqual({ materials: 0, energy: 0, gold: 0 });
  });
});
