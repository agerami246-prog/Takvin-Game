import { describe, expect, it } from 'vitest';
import {
  calculateShipStats,
  calculateTripFuelCost,
  createSpaceship,
  getComponentUpgradeCost,
  getShipBuildCost,
  refuelShip,
  repairShip,
  SHIP_CLASSES,
  SHIP_COMPONENT_TYPES,
  SPACESHIP_ENGINE_CONFIG,
  upgradeShipComponent,
  type SpaceshipState,
} from '../spaceshipEngine';

describe('spaceshipEngine', () => {
  it('initializes every ship class deterministically with distinct roles, tiers, and full tanks/HP', () => {
    const ships = SHIP_CLASSES.map((shipClass, idx) =>
      createSpaceship(`ship_${idx + 1}`, `Vessel ${shipClass}`, shipClass),
    );

    const [scout, freighter, corvette, colonyShip, dreadnought] = ships;

    // Determinism check
    expect(createSpaceship('ship_1', 'Vessel scout', 'scout')).toEqual(scout);

    // Every ship starts docked, full HP, full fuel, all components Lv 1, tier 1..5
    for (let i = 0; i < ships.length; i += 1) {
      const ship = ships[i];
      expect(ship.status).toBe('docked');
      expect(ship.tier).toBe(i + 1);
      expect(ship.currentHp).toBe(ship.maxHp);
      expect(ship.currentFuel).toBe(ship.maxFuel);
      for (const comp of SHIP_COMPONENT_TYPES) {
        expect(ship.components[comp]).toBe(1);
      }
    }

    // Class specialization invariants
    expect(scout.speed).toBeGreaterThan(freighter.speed);
    expect(freighter.cargoCapacity).toBeGreaterThan(corvette.cargoCapacity);
    expect(colonyShip.cargoCapacity).toBeGreaterThan(freighter.cargoCapacity);
    expect(corvette.firepower).toBeGreaterThan(freighter.firepower);
    expect(dreadnought.combatPower).toBeGreaterThan(corvette.combatPower);
    expect(dreadnought.maxHp).toBeGreaterThan(colonyShip.maxHp);
  });

  it('returns positive, monotonically scaling ship build costs by tier without leaking mutable references', () => {
    const costs = SHIP_CLASSES.map((shipClass) => getShipBuildCost(shipClass));

    for (let i = 0; i < costs.length; i += 1) {
      expect(costs[i].materials).toBeGreaterThan(0);
      expect(costs[i].energy).toBeGreaterThan(0);
      expect(costs[i].gold).toBeGreaterThan(0);
      if (i > 0) {
        const prevTotal =
          costs[i - 1].materials + costs[i - 1].energy + costs[i - 1].gold;
        const currTotal =
          costs[i].materials + costs[i].energy + costs[i].gold;
        expect(currTotal).toBeGreaterThan(prevTotal);
      }
    }

    // Mutating returned object does not affect future calls
    const scoutCost = getShipBuildCost('scout');
    const originalMaterials = scoutCost.materials;
    scoutCost.materials = 999999;
    expect(getShipBuildCost('scout').materials).toBe(originalMaterials);
  });

  it('recalculates all derived stats deterministically from shipClass and component levels', () => {
    const baseCorvette = createSpaceship('c_1', 'Aegis', 'corvette');
    const upgradedShape: SpaceshipState = {
      ...baseCorvette,
      components: {
        hull: 4,
        engine: 3,
        fuel_tank: 5,
        armor: 4,
        weapons: 6,
        cargo_bay: 2,
      },
    };

    const statsA = calculateShipStats(upgradedShape);
    const statsB = calculateShipStats(upgradedShape);

    expect(statsA).toEqual(statsB);
    expect(statsA.maxHp).toBeGreaterThan(baseCorvette.maxHp);
    expect(statsA.speed).toBeGreaterThan(baseCorvette.speed);
    expect(statsA.maxFuel).toBeGreaterThan(baseCorvette.maxFuel);
    expect(statsA.armorRating).toBeGreaterThan(baseCorvette.armorRating);
    expect(statsA.firepower).toBeGreaterThan(baseCorvette.firepower);
    expect(statsA.cargoCapacity).toBeGreaterThan(baseCorvette.cargoCapacity);
    expect(statsA.combatPower).toBeGreaterThan(baseCorvette.combatPower);
  });

  it('upgrades a component cleanly when affordable and does not mutate the original ship', () => {
    const ship = createSpaceship('s_up', 'Vanguard', 'corvette');
    const cost = getComponentUpgradeCost(ship, 'weapons');

    const result = upgradeShipComponent(ship, 'weapons', {
      materials: cost.materials + 50,
      energy: cost.energy + 50,
      gold: cost.gold + 50,
    });

    expect(result.success).toBe(true);
    expect(result.reason).toBeUndefined();
    expect(result.costPaid).toEqual(cost);
    expect(result.updatedShip.components.weapons).toBe(2);
    expect(result.updatedShip.firepower).toBeGreaterThan(ship.firepower);
    expect(result.updatedShip.combatPower).toBeGreaterThan(ship.combatPower);

    // Input ship stays completely untouched
    expect(ship.components.weapons).toBe(1);
    expect(ship.firepower).toBe(calculateShipStats(ship).firepower);
  });

  it('rejects component upgrades when resources are insufficient and charges zero cost', () => {
    const ship = createSpaceship('s_poor', 'Nomad', 'freighter');
    const cost = getComponentUpgradeCost(ship, 'cargo_bay');

    const result = upgradeShipComponent(ship, 'cargo_bay', {
      materials: cost.materials,
      energy: cost.energy,
      gold: cost.gold - 1,
    });

    expect(result.success).toBe(false);
    expect(result.costPaid).toEqual({ materials: 0, energy: 0, gold: 0 });
    expect(result.updatedShip).toEqual(ship);
    expect(result.reason).toContain('gold');
  });

  it('scales component upgrade costs with level and enforces the level-10 maximum cap', () => {
    let ship = createSpaceship('s_max', 'Titan', 'dreadnought');
    const wallet = { materials: 1_000_000, energy: 1_000_000, gold: 1_000_000 };

    let prevCostTotal = 0;
    for (let lv = 1; lv < SPACESHIP_ENGINE_CONFIG.maxComponentLevel; lv += 1) {
      const stepCost = getComponentUpgradeCost(ship, 'hull');
      const total = stepCost.materials + stepCost.energy + stepCost.gold;
      expect(total).toBeGreaterThan(prevCostTotal);
      prevCostTotal = total;

      const res = upgradeShipComponent(ship, 'hull', wallet);
      expect(res.success).toBe(true);
      ship = res.updatedShip;
      expect(ship.components.hull).toBe(lv + 1);
    }

    // At max level (10), upgrade cost is zero and further upgrade fails
    expect(getComponentUpgradeCost(ship, 'hull')).toEqual({
      materials: 0,
      energy: 0,
      gold: 0,
    });

    const capped = upgradeShipComponent(ship, 'hull', wallet);
    expect(capped.success).toBe(false);
    expect(capped.updatedShip.components.hull).toBe(10);
    expect(capped.costPaid).toEqual({ materials: 0, energy: 0, gold: 0 });
    expect(capped.reason).toBeDefined();
  });

  it('refuels ships accurately within maxFuel, requested amount, and available energy caps', () => {
    const base = createSpaceship('s_fuel', 'Pathfinder', 'scout');
    const lowFuelShip: SpaceshipState = {
      ...base,
      currentFuel: 30, // missing 90
    };

    // Partial requested refuel
    const partial = refuelShip(lowFuelShip, 500, 40);
    expect(partial.fuelAdded).toBe(40);
    expect(partial.energySpent).toBe(40);
    expect(partial.remainingEnergy).toBe(460);
    expect(partial.updatedShip.currentFuel).toBe(70);

    // Full refuel bounded by maxFuel when amount omitted
    const full = refuelShip(lowFuelShip, 500);
    expect(full.fuelAdded).toBe(90);
    expect(full.updatedShip.currentFuel).toBe(base.maxFuel);
    expect(full.remainingEnergy).toBe(410);

    // Bounded by available energy when energy is scarce
    const limited = refuelShip(lowFuelShip, 25);
    expect(limited.fuelAdded).toBe(25);
    expect(limited.energySpent).toBe(25);
    expect(limited.remainingEnergy).toBe(0);
    expect(limited.updatedShip.currentFuel).toBe(55);
  });

  it('repairs damaged ships cleanly without exceeding maxHp and restores docked status at full HP', () => {
    const base = createSpaceship('s_rep', 'Bastion', 'corvette');
    const damagedShip: SpaceshipState = {
      ...base,
      currentHp: 100, // missing 180
      status: 'damaged',
    };

    // Partial repair due to limited materials keeps damaged status
    const partial = repairShip(damagedShip, 50);
    expect(partial.hpRestored).toBe(50);
    expect(partial.materialsSpent).toBe(50);
    expect(partial.remainingMaterials).toBe(0);
    expect(partial.updatedShip.currentHp).toBe(150);
    expect(partial.updatedShip.status).toBe('damaged');

    // Full repair restores maxHp and transitions status back to docked
    const full = repairShip(damagedShip, 500);
    expect(full.hpRestored).toBe(base.maxHp - 100);
    expect(full.updatedShip.currentHp).toBe(base.maxHp);
    expect(full.updatedShip.status).toBe('docked');
    expect(full.remainingMaterials).toBe(500 - (base.maxHp - 100));
  });

  it('calculates interplanetary trip fuel cost scaling with distance, ship class, and engine efficiency', () => {
    const scout = createSpaceship('s_t1', 'Dart', 'scout');
    const dreadnought = createSpaceship('s_t2', 'Sovereign', 'dreadnought');

    // Zero / negative distance costs 0 fuel
    expect(calculateTripFuelCost(scout, 0)).toBe(0);
    expect(calculateTripFuelCost(scout, -50)).toBe(0);

    const shortTrip = calculateTripFuelCost(scout, 25);
    const longTrip = calculateTripFuelCost(scout, 100);
    expect(shortTrip).toBeGreaterThan(0);
    expect(longTrip).toBeGreaterThan(shortTrip);

    // Heavier dreadnought burns more fuel than nimble scout at same engine level
    expect(calculateTripFuelCost(dreadnought, 100)).toBeGreaterThan(longTrip);

    // Upgrading engine reduces trip fuel cost for the same distance
    const upgradedEngineScout: SpaceshipState = {
      ...scout,
      components: { ...scout.components, engine: 6 },
    };
    const efficientLongTrip = calculateTripFuelCost(upgradedEngineScout, 100);
    expect(efficientLongTrip).toBeGreaterThan(0);
    expect(efficientLongTrip).toBeLessThan(longTrip);
  });

  it('guards every function against NaN, Infinity, and negative values', () => {
    const corrupted: SpaceshipState = {
      id: '  ',
      name: '',
      shipClass: 'corvette',
      tier: Number.NaN,
      components: {
        hull: Number.NaN,
        engine: -10,
        fuel_tank: Number.POSITIVE_INFINITY,
        armor: 99,
        weapons: Number.NEGATIVE_INFINITY,
        cargo_bay: 0,
      },
      maxHp: Number.NaN,
      currentHp: -50,
      speed: Number.NaN,
      maxFuel: Number.NaN,
      currentFuel: Number.POSITIVE_INFINITY,
      armorRating: Number.NaN,
      firepower: Number.NaN,
      cargoCapacity: Number.NaN,
      combatPower: Number.NaN,
      status: 'docked',
    };

    const stats = calculateShipStats(corrupted);
    for (const val of Object.values(stats)) {
      expect(Number.isFinite(val)).toBe(true);
      expect(val).toBeGreaterThan(0);
    }

    const badUpgrade = upgradeShipComponent(corrupted, 'hull', {
      materials: Number.NaN,
      energy: -100,
      gold: Number.POSITIVE_INFINITY,
    });
    expect(badUpgrade.success).toBe(false);
    expect(Number.isFinite(badUpgrade.updatedShip.maxHp)).toBe(true);
    expect(badUpgrade.updatedShip.currentHp).toBeGreaterThanOrEqual(0);
    expect(badUpgrade.updatedShip.currentFuel).toBeLessThanOrEqual(
      badUpgrade.updatedShip.maxFuel,
    );

    const badRefuel = refuelShip(corrupted, Number.NaN, -20);
    expect(badRefuel.fuelAdded).toBe(0);
    expect(badRefuel.energySpent).toBe(0);
    expect(Number.isFinite(badRefuel.remainingEnergy)).toBe(true);

    const badRepair = repairShip(corrupted, Number.NEGATIVE_INFINITY);
    expect(badRepair.hpRestored).toBe(0);
    expect(badRepair.materialsSpent).toBe(0);
    expect(Number.isFinite(badRepair.remainingMaterials)).toBe(true);

    expect(calculateTripFuelCost(corrupted, Number.NaN)).toBe(0);
    expect(calculateTripFuelCost(corrupted, Number.POSITIVE_INFINITY)).toBe(0);
    expect(calculateTripFuelCost(corrupted, -100)).toBe(0);
  });
});
